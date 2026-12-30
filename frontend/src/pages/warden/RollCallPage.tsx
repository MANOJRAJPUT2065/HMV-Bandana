import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { AttendanceEntry, AttendanceStatus, ListResponse } from "@/lib/types";
import { todayIst } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form-controls";

export function RollCallPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [date, setDate] = useState(todayIst());
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});

  const query = useQuery({
    queryKey: ["attendance", user?.hostel_id, date],
    queryFn: async () => {
      const res = await api.get<AttendanceEntry[] | ListResponse<AttendanceEntry>>(
        "/attendance",
        { hostel_id: user?.hostel_id || undefined, date },
      );
      return Array.isArray(res) ? res : res.items || [];
    },
  });

  useEffect(() => {
    if (!query.data) return;
    const map: Record<string, AttendanceStatus> = {};
    for (const row of query.data) map[row.student_id] = row.status;
    setMarks(map);
  }, [query.data]);

  const save = useMutation({
    mutationFn: () =>
      api.post("/attendance", {
        date,
        entries: Object.entries(marks).map(([student_id, status]) => ({ student_id, status })),
      }),
    onSuccess: () => {
      toast.success("Night roll call saved.");
      void qc.invalidateQueries({ queryKey: ["attendance"] });
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Night Roll Call"
        subtitle="Students on active outpass are auto-marked ON_LEAVE. Absent without outpass raises an alert."
        action={
          <div className="flex items-center gap-2">
            <Input
              type="date"
              className="w-40"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              Save Roll Call
            </Button>
          </div>
        }
      />

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.length === 0 && (
        <EmptyState title="No students found for roll call" />
      )}
      {query.data && query.data.length > 0 && (
        <div className="space-y-2">
          {query.data.map((row) => {
            const current = marks[row.student_id] || row.status;
            return (
              <Card
                key={row.student_id}
                className="flex flex-wrap items-center justify-between gap-2 p-3.5"
              >
                <div className="text-sm">
                  <p className="font-bold">
                    {row.student_name || row.student_id}{" "}
                    {row.room_number && (
                      <span className="font-normal text-warm-muted">· Room {row.room_number}</span>
                    )}
                  </p>
                  <p className="text-xs text-warm-muted">{row.roll_no}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  {row.auto_marked || current === "ON_LEAVE" ? (
                    <Badge variant={statusVariant("ON_LEAVE")}>ON LEAVE (Auto)</Badge>
                  ) : (
                    (["PRESENT", "ABSENT"] as const).map((st) => (
                      <Button
                        key={st}
                        size="sm"
                        variant={
                          current === st ? (st === "PRESENT" ? "teal" : "danger") : "outline"
                        }
                        onClick={() => setMarks((p) => ({ ...p, [row.student_id]: st }))}
                      >
                        {st}
                      </Button>
                    ))
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
