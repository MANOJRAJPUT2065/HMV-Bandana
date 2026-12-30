import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { AttendanceRow, AttendanceSaveResult, AttendanceStatus, Hostel } from "@/lib/types";
import { todayIstDate } from "@/lib/time";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form-controls";

export function RollCallPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [date, setDate] = useState(todayIstDate());
  const [floor, setFloor] = useState("");
  const [marks, setMarks] = useState<Record<number, AttendanceStatus>>({});
  const [dirty, setDirty] = useState(false);

  const hostelsQuery = useQuery({
    queryKey: ["hostels"],
    queryFn: () => api.get<Hostel[]>("/hostels"),
  });
  const floorCount = hostelsQuery.data?.find((h) => h.id === user?.hostel_id)?.floors ?? 3;

  const query = useQuery({
    queryKey: ["attendance", user?.hostel_id, date, floor],
    queryFn: () =>
      api.get<AttendanceRow[]>("/attendance", {
        hostel_id: user?.hostel_id ?? undefined,
        date,
        floor: floor ? Number(floor) : undefined,
      }),
  });

  // Prefill with the saved / suggested status (null = not marked yet).
  useEffect(() => {
    if (!query.data) return;
    const map: Record<number, AttendanceStatus> = {};
    for (const row of query.data) {
      if (row.has_active_outpass) map[row.student.id] = "ON_LEAVE";
      else if (row.status) map[row.student.id] = row.status;
    }
    setMarks(map);
    setDirty(false);
  }, [query.data]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const markAllPresent = () => {
    if (!query.data) return;
    const next: Record<number, AttendanceStatus> = { ...marks };
    for (const row of query.data) {
      if (!row.has_active_outpass) next[row.student.id] = "PRESENT";
    }
    setMarks(next);
    setDirty(true);
  };

  const unmarked = (query.data || []).filter((r) => !marks[r.student.id]).length;

  const save = useMutation({
    mutationFn: () =>
      api.post<AttendanceSaveResult>("/attendance", {
        date,
        entries: Object.entries(marks).map(([student_id, status]) => ({
          student_id: Number(student_id),
          status,
        })),
      }),
    onSuccess: (res) => {
      toast.success(
        `Night roll call saved: ${res.saved} marked, ${res.on_leave} on leave` +
          (res.absent_alerts ? `, ${res.absent_alerts} absence alert(s) sent.` : "."),
      );
      setDirty(false);
      void qc.invalidateQueries({ queryKey: ["attendance"] });
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Night Roll Call"
        subtitle="Students on active outpass are auto-marked ON_LEAVE. Absent without outpass raises an alert."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Select className="w-32" value={floor} onChange={(e) => setFloor(e.target.value)}>
              <option value="">All floors</option>
              {Array.from({ length: floorCount }, (_, i) => i + 1).map((f) => (
                <option key={f} value={f}>
                  Floor {f}
                </option>
              ))}
            </Select>
            <Input
              type="date"
              className="w-40"
              value={date}
              max={todayIstDate()}
              onChange={(e) => setDate(e.target.value)}
            />
            <Button
              variant="outline"
              disabled={!query.data?.length}
              onClick={markAllPresent}
            >
              Mark all present
            </Button>
            <Button
              loading={save.isPending}
              disabled={Object.keys(marks).length === 0}
              title={unmarked ? `${unmarked} student(s) not marked yet` : undefined}
              onClick={() => save.mutate()}
            >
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
            const current = marks[row.student.id];
            return (
              <Card
                key={row.student.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3.5"
              >
                <div className="text-sm">
                  <p className="font-bold">
                    {row.student.full_name}{" "}
                    {row.room_number && (
                      <span className="font-normal text-warm-muted">· Room {row.room_number}</span>
                    )}
                  </p>
                  <p className="text-xs text-warm-muted">
                    {row.student.roll_no}
                    {!current && <span className="ml-1 text-amber-700">· not marked</span>}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {row.has_active_outpass ? (
                    <Badge variant={statusVariant("ON_LEAVE")}>ON LEAVE (Auto)</Badge>
                  ) : (
                    (["PRESENT", "ABSENT"] as const).map((st) => (
                      <Button
                        key={st}
                        size="sm"
                        variant={
                          current === st ? (st === "PRESENT" ? "teal" : "danger") : "outline"
                        }
                        onClick={() => {
                          setMarks((p) => ({ ...p, [row.student.id]: st }));
                          setDirty(true);
                        }}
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
