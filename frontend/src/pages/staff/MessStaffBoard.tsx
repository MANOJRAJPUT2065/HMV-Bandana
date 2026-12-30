import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type {
  DietRequest,
  Hostel,
  Id,
  ListResponse,
  MessFeedback,
  MessHeadcount,
  MessMenu,
} from "@/lib/types";
import { formatIstDate, todayIstDate } from "@/lib/time";
import { formatEnum, weekStartIst } from "@/lib/utils";
import { EmptyState, ErrorState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-controls";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function MessStaffBoard() {
  const qc = useQueryClient();
  const [hostelId, setHostelId] = useState("");
  const [weekStart, setWeekStart] = useState(weekStartIst());
  const [day, setDay] = useState(0); // 0 = Monday (backend day_of_week)
  const [breakfast, setBreakfast] = useState("");
  const [lunch, setLunch] = useState("");
  const [snacks, setSnacks] = useState("");
  const [dinner, setDinner] = useState("");
  const [countDate, setCountDate] = useState(todayIstDate());

  const hostelsQuery = useQuery({
    queryKey: ["hostels"],
    queryFn: () => api.get<Hostel[]>("/hostels"),
  });

  const effectiveHostelId: Id | undefined = hostelId
    ? Number(hostelId)
    : hostelsQuery.data?.[0]?.id;

  const menuQuery = useQuery({
    queryKey: ["mess-menu", effectiveHostelId, weekStart],
    queryFn: () =>
      api.get<MessMenu>("/mess/menu", { hostel_id: effectiveHostelId, week_start: weekStart }),
    enabled: effectiveHostelId !== undefined,
  });

  // Prefill the editor with the saved (or template) menu for the chosen day.
  useEffect(() => {
    const d = menuQuery.data?.days.find((x) => x.day_of_week === day);
    setBreakfast(d?.breakfast ?? "");
    setLunch(d?.lunch ?? "");
    setSnacks(d?.snacks ?? "");
    setDinner(d?.dinner ?? "");
  }, [menuQuery.data, day]);

  const headcountQuery = useQuery({
    queryKey: ["mess-headcount", effectiveHostelId, countDate],
    queryFn: () =>
      api.get<MessHeadcount>("/mess/headcount", { hostel_id: effectiveHostelId, date: countDate }),
    enabled: effectiveHostelId !== undefined,
  });

  const dietQuery = useQuery({
    queryKey: ["mess-diet-requests", "PENDING"],
    queryFn: () =>
      api.get<ListResponse<DietRequest>>("/mess/diet-requests", {
        status: "PENDING",
        page: 1,
        page_size: 50,
      }),
  });

  const feedbackQuery = useQuery({
    queryKey: ["mess-feedback", effectiveHostelId],
    queryFn: () =>
      api.get<ListResponse<MessFeedback>>("/mess/feedback", {
        hostel_id: effectiveHostelId,
        page: 1,
        page_size: 20,
      }),
    enabled: effectiveHostelId !== undefined,
  });

  const saveMenu = useMutation({
    mutationFn: () =>
      api.put<MessMenu>("/mess/menu", {
        hostel_id: effectiveHostelId,
        week_start: weekStart,
        days: [{ day_of_week: day, breakfast, lunch, snacks, dinner }],
      }),
    onSuccess: () => {
      toast.success("Mess menu saved.");
      void qc.invalidateQueries({ queryKey: ["mess-menu"] });
    },
  });

  const decide = useMutation({
    mutationFn: (p: { id: Id; decision: "APPROVE" | "REJECT" }) =>
      api.patch<DietRequest>(`/mess/diet-requests/${p.id}`, { decision: p.decision, note: null }),
    onSuccess: (_r, p) => {
      toast.success(p.decision === "APPROVE" ? "Diet request approved." : "Diet request rejected.");
      void qc.invalidateQueries({ queryKey: ["mess-diet-requests"] });
    },
  });

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader
        title="Mess Menu Editor"
        subtitle="Update weekly menu per hostel (students on outpass are auto-marked off meals)."
      />
      <Card>
        <CardHeader>
          <CardTitle>Edit Day Menu</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="ms-h">Hostel</Label>
              <Select id="ms-h" value={hostelId} onChange={(e) => setHostelId(e.target.value)}>
                {(hostelsQuery.data || []).map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="ms-w">Week start</Label>
              <Input id="ms-w" type="date" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ms-d">Day</Label>
              <Select id="ms-d" value={day} onChange={(e) => setDay(Number(e.target.value))}>
                {DAYS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          {menuQuery.data?.is_template && (
            <p className="text-xs text-warm-muted">
              No menu saved for this week yet — showing the default template.
            </p>
          )}
          <div>
            <Label htmlFor="ms-b">Breakfast</Label>
            <Input id="ms-b" value={breakfast} onChange={(e) => setBreakfast(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="ms-l">Lunch</Label>
            <Input id="ms-l" value={lunch} onChange={(e) => setLunch(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="ms-s">Snacks</Label>
            <Input id="ms-s" value={snacks} onChange={(e) => setSnacks(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="ms-dn">Dinner</Label>
            <Input id="ms-dn" value={dinner} onChange={(e) => setDinner(e.target.value)} />
          </div>
          <Button
            disabled={effectiveHostelId === undefined}
            loading={saveMenu.isPending}
            onClick={() => saveMenu.mutate()}
          >
            Save Menu
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Meal Headcount</CardTitle>
            <Input
              type="date"
              className="w-44"
              value={countDate}
              onChange={(e) => setCountDate(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent>
          {headcountQuery.isError && <ErrorState onRetry={() => headcountQuery.refetch()} />}
          {headcountQuery.data && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {headcountQuery.data.meals.map((m) => (
                <div key={m.meal} className="rounded-xl border border-warm-border p-3 text-sm">
                  <p className="text-xs font-semibold text-warm-muted">{formatEnum(m.meal)}</p>
                  <p className="text-2xl font-extrabold text-plum">{m.expected}</p>
                  <p className="text-xs text-warm-muted">
                    {m.off} off of {m.residents}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pending Diet Requests</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {dietQuery.isError && <ErrorState onRetry={() => dietQuery.refetch()} />}
          {dietQuery.data && dietQuery.data.items.length === 0 && (
            <EmptyState title="No pending diet requests" />
          )}
          {(dietQuery.data?.items || []).map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warm-border p-3 text-sm"
            >
              <div>
                <p className="font-bold">
                  {r.student.full_name}
                  {r.student.roll_no ? ` (${r.student.roll_no})` : ""}{" "}
                  <Badge variant="plum">{formatEnum(r.diet_type)}</Badge>
                </p>
                {r.details && <p className="mt-0.5 text-xs text-warm-muted">{r.details}</p>}
              </div>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="teal"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate({ id: r.id, decision: "APPROVE" })}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate({ id: r.id, decision: "REJECT" })}
                >
                  Reject
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Meal Feedback</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {feedbackQuery.isError && <ErrorState onRetry={() => feedbackQuery.refetch()} />}
          {feedbackQuery.data && feedbackQuery.data.items.length === 0 && (
            <p className="py-4 text-center text-xs text-warm-muted">No feedback yet</p>
          )}
          {(feedbackQuery.data?.items || []).map((f) => (
            <div key={f.id} className="rounded-xl border border-warm-border p-2.5 text-sm">
              <p className="text-xs text-warm-muted">
                {formatIstDate(f.date)} · {formatEnum(f.meal)} ·{" "}
                <span className="font-bold text-plum">{f.rating}/5</span>
              </p>
              {f.comment && <p className="mt-0.5">{f.comment}</p>}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
