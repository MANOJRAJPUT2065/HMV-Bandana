import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dumbbell } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatInTimeZone } from "date-fns-tz";
import type { GymSlot } from "@/lib/types";
import { IST_TZ } from "@/lib/time";
import { todayIst } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-controls";

/** "06:00" in India time. */
function istTime(iso: string): string {
  return formatInTimeZone(new Date(iso), IST_TZ, "HH:mm");
}

export function GymPage() {
  const [date, setDate] = useState(todayIst());
  const [cancelBookingId, setCancelBookingId] = useState<number | null>(null);
  const qc = useQueryClient();

  const slotsQuery = useQuery({
    queryKey: ["gym-slots", date],
    queryFn: () => api.get<GymSlot[]>("/gym/slots", { date }),
  });

  const book = useMutation({
    mutationFn: (slotId: number) => api.post("/gym/bookings", { slot_id: slotId }),
    onSuccess: () => {
      toast.success("Gym slot booked.");
      void qc.invalidateQueries({ queryKey: ["gym-slots"] });
    },
  });

  const cancel = useMutation({
    mutationFn: (bookingId: number) => api.delete(`/gym/bookings/${bookingId}`),
    onSuccess: () => {
      toast.success("Gym booking cancelled.");
      setCancelBookingId(null);
      void qc.invalidateQueries({ queryKey: ["gym-slots"] });
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Women-Only Gym"
        subtitle="1-hour slots (06:00–08:00 & 17:00–20:00). One booking per day; cancel at least 1 hour before."
        action={
          <div className="w-44">
            <Label htmlFor="gym-date" className="sr-only">
              Date
            </Label>
            <Input
              id="gym-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        }
      />

      <p className="rounded-xl border border-plum-border bg-plum-soft px-4 py-2.5 text-xs text-plum">
        Please attend your booked slot — 3 no-shows in 30 days pause bookings for 7 days.
      </p>

      {slotsQuery.isLoading && <LoadingState />}
      {slotsQuery.isError && <ErrorState onRetry={() => slotsQuery.refetch()} />}
      {slotsQuery.data && slotsQuery.data.length === 0 && (
        <EmptyState title="No gym slots available for this date" />
      )}
      {slotsQuery.data && slotsQuery.data.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {slotsQuery.data.map((slot) => {
            const full = slot.available <= 0;
            const started = new Date(slot.start_at).getTime() <= Date.now();
            return (
              <Card key={slot.id} className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-bold text-plum">
                      <Dumbbell className="h-4 w-4" />
                      {istTime(slot.start_at)} – {istTime(slot.end_at)}
                    </span>
                    <Badge variant={full || started ? "danger" : "teal"}>
                      {slot.booked}/{slot.capacity}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-warm-muted">
                    Trainer: <strong className="text-warm-text">{slot.trainer_name}</strong>
                  </p>
                </div>

                <div className="mt-4">
                  {slot.my_booking_id ? (
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => setCancelBookingId(slot.my_booking_id!)}
                    >
                      Booked · Cancel
                    </Button>
                  ) : (
                    <Button
                      className="w-full"
                      disabled={full || started}
                      loading={book.isPending}
                      onClick={() => book.mutate(slot.id)}
                    >
                      {started ? "Started" : full ? "Slot Full" : "Book Slot"}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelBookingId)}
        title="Cancel gym booking?"
        description="Your spot will be freed for another student."
        confirmLabel="Cancel booking"
        loading={cancel.isPending}
        onCancel={() => setCancelBookingId(null)}
        onConfirm={() => cancelBookingId && cancel.mutate(cancelBookingId)}
      />
    </div>
  );
}
