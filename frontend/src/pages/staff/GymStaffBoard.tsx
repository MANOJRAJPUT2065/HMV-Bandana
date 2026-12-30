import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { GymSlot, ListResponse } from "@/lib/types";
import { todayIst } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form-controls";

export function GymStaffBoard() {
  const [date, setDate] = useState(todayIst());
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["gym-slots", "staff", date],
    queryFn: async () => {
      const res = await api.get<GymSlot[] | ListResponse<GymSlot>>("/gym/slots", { date });
      return Array.isArray(res) ? res : res.items || [];
    },
  });

  const mark = useMutation({
    mutationFn: (p: { bookingId: string; status: "PRESENT" | "NO_SHOW" }) =>
      api.patch(`/gym/bookings/${p.bookingId}/attendance`, { status: p.status }),
    onSuccess: () => {
      toast.success("Attendance marked.");
      void qc.invalidateQueries({ queryKey: ["gym-slots"] });
    },
  });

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
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.length === 0 && <EmptyState title="No gym slots for this date" />}
      {query.data && query.data.length > 0 && (
        <div className="space-y-4">
          {query.data.map((slot) => (
            <Card key={slot.id} className="p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-plum">
                    {slot.start_time} – {slot.end_time}
                  </h3>
                  <p className="text-xs text-warm-muted">Trainer: {slot.trainer_name}</p>
                </div>
                <Badge variant="teal">
                  {slot.booked_count}/{slot.capacity} booked
                </Badge>
              </div>
              {slot.bookings && slot.bookings.length > 0 ? (
                <div className="space-y-2">
                  {slot.bookings.map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warm-border p-2.5 text-sm"
                    >
                      <span>
                        <strong>{b.student_name}</strong>{" "}
                        <span className="text-xs text-warm-muted">({b.roll_no})</span>
                      </span>
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          variant={b.status === "PRESENT" ? "teal" : "outline"}
                          onClick={() => mark.mutate({ bookingId: b.id, status: "PRESENT" })}
                        >
                          Present
                        </Button>
                        <Button
                          size="sm"
                          variant={b.status === "NO_SHOW" ? "danger" : "outline"}
                          onClick={() => mark.mutate({ bookingId: b.id, status: "NO_SHOW" })}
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
          ))}
        </div>
      )}
    </div>
  );
}
