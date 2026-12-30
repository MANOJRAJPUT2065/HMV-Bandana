import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatInTimeZone } from "date-fns-tz";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { GymBooking, GymSlot, Id, ListResponse } from "@/lib/types";
import { IST_TZ, todayIstDate } from "@/lib/time";
import { formatEnum } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form-controls";

function istTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : formatInTimeZone(d, IST_TZ, "h:mm a");
}

export function GymStaffBoard() {
  const [date, setDate] = useState(todayIstDate());
  const qc = useQueryClient();

  const slotsQuery = useQuery({
    queryKey: ["gym-slots", "staff", date],
    queryFn: () => api.get<GymSlot[]>("/gym/slots", { date }),
  });

  // One call for the whole day; grouped by slot_id below.
  const bookingsQuery = useQuery({
    queryKey: ["gym-bookings", "staff", date],
    queryFn: () =>
      api.get<ListResponse<GymBooking>>("/gym/bookings", { date, page: 1, page_size: 100 }),
  });

  const mark = useMutation({
    mutationFn: (p: { bookingId: Id; status: "PRESENT" | "ABSENT" }) =>
      api.patch<GymBooking>(`/gym/bookings/${p.bookingId}/attendance`, { status: p.status }),
    onSuccess: () => {
      toast.success("Attendance marked.");
      void qc.invalidateQueries({ queryKey: ["gym-bookings"] });
      void qc.invalidateQueries({ queryKey: ["gym-slots"] });
    },
  });

  const bookingsBySlot = new Map<Id, GymBooking[]>();
  for (const b of bookingsQuery.data?.items || []) {
    if (b.status === "CANCELLED") continue;
    const list = bookingsBySlot.get(b.slot_id) || [];
    list.push(b);
    bookingsBySlot.set(b.slot_id, list);
  }
  const now = Date.now();
  const isLoading = slotsQuery.isLoading || bookingsQuery.isLoading;
  const isError = slotsQuery.isError || bookingsQuery.isError;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Gym Attendance Board"
        subtitle="3 no-shows in 30 days automatically block bookings for 7 days."
        action={
          <Input
            type="date"
            className="w-44"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        }
      />
      {isLoading && <LoadingState />}
      {isError && (
        <ErrorState
          onRetry={() => {
            void slotsQuery.refetch();
            void bookingsQuery.refetch();
          }}
        />
      )}
      {!isLoading && slotsQuery.data && slotsQuery.data.length === 0 && (
        <EmptyState title="No gym slots for this date" />
      )}
      {!isLoading && slotsQuery.data && slotsQuery.data.length > 0 && (
        <div className="space-y-4">
          {slotsQuery.data.map((slot) => {
            const bookings = bookingsBySlot.get(slot.id) || [];
            const started = new Date(slot.start_at).getTime() <= now;
            return (
              <Card key={slot.id} className="p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-plum">
                      {istTime(slot.start_at)} – {istTime(slot.end_at)}
                    </h3>
                    <p className="text-xs text-warm-muted">Trainer: {slot.trainer_name}</p>
                  </div>
                  <Badge variant="teal">
                    {slot.booked}/{slot.capacity} booked
                  </Badge>
                </div>
                {bookings.length > 0 ? (
                  <div className="space-y-2">
                    {!started && (
                      <p className="text-xs text-warm-muted">
                        Attendance can be marked once the slot starts.
                      </p>
                    )}
                    {bookings.map((b) => (
                      <div
                        key={b.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warm-border p-2.5 text-sm"
                      >
                        <span>
                          <strong>{b.student.full_name}</strong>{" "}
                          {b.student.roll_no && (
                            <span className="text-xs text-warm-muted">({b.student.roll_no})</span>
                          )}{" "}
                          <Badge variant={statusVariant(b.status)}>{formatEnum(b.status)}</Badge>
                        </span>
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            variant={b.status === "ATTENDED" ? "teal" : "outline"}
                            disabled={!started || mark.isPending}
                            onClick={() => mark.mutate({ bookingId: b.id, status: "PRESENT" })}
                          >
                            Present
                          </Button>
                          <Button
                            size="sm"
                            variant={b.status === "NO_SHOW" ? "danger" : "outline"}
                            disabled={!started || mark.isPending}
                            onClick={() => mark.mutate({ bookingId: b.id, status: "ABSENT" })}
                          >
                            No-show
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-warm-muted">No bookings for this slot yet.</p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
