import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { HostelSetting, ListResponse } from "@/lib/types";
import { ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-controls";
import type { ConfidentialReport } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";
import { EmptyState } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";

export function ChiefSettingsPage() {
  const qc = useQueryClient();
  const [curfew, setCurfew] = useState("20:00");
  const [visitorStart, setVisitorStart] = useState("10:00");
  const [visitorEnd, setVisitorEnd] = useState("18:00");
  const [gymCap, setGymCap] = useState("15");

  const query = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const s = await api.get<HostelSetting>("/settings");
      setCurfew(s.curfew_time || "20:00");
      setVisitorStart(s.visitor_start_time || "10:00");
      setVisitorEnd(s.visitor_end_time || "18:00");
      setGymCap(String(s.gym_slot_capacity || 15));
      return s;
    },
  });

  const save = useMutation({
    mutationFn: () =>
      api.patch("/settings", {
        curfew_time: curfew,
        visitor_start_time: visitorStart,
        visitor_end_time: visitorEnd,
        gym_slot_capacity: Number(gymCap),
      }),
    onSuccess: () => {
      toast.success("Hostel settings updated.");
      void qc.invalidateQueries({ queryKey: ["settings"] });
    },
  });

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader
        title="Hostel Settings"
        subtitle="Curfew, visitor lounge hours, and gym slot capacity."
      />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && (
        <Card>
          <CardHeader>
            <CardTitle>Global &amp; Curfew Defaults</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="s-curfew">Curfew time</Label>
              <Input id="s-curfew" type="time" value={curfew} onChange={(e) => setCurfew(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="s-gym">Gym capacity per slot</Label>
              <Input id="s-gym" type="number" min={1} value={gymCap} onChange={(e) => setGymCap(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="s-vs">Visitor hours start</Label>
              <Input id="s-vs" type="time" value={visitorStart} onChange={(e) => setVisitorStart(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="s-ve">Visitor hours end</Label>
              <Input id="s-ve" type="time" value={visitorEnd} onChange={(e) => setVisitorEnd(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <Button loading={save.isPending} onClick={() => save.mutate()}>
                Save Settings
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function ChiefReportsPage() {
  const query = useQuery({
    queryKey: ["confidential-reports"],
    queryFn: () => api.get<ListResponse<ConfidentialReport>>("/reports", { page: 1, page_size: 30 }),
  });

  return (
    <div>
      <PageHeader
        title="Confidential Reports"
        subtitle="Visible exclusively to the Chief Warden. Never shared with wardens or staff."
      />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && (
        <EmptyState title="No confidential reports" />
      )}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          {query.data.items.map((r) => (
            <Card key={r.id} className="border-plum-border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Lock className="h-4 w-4 text-plum" />
                <Badge variant="danger">{r.category}</Badge>
                {r.anonymous ? (
                  <Badge variant="muted">Anonymous</Badge>
                ) : (
                  <Badge variant="plum">{r.reporter_name || "Identified"}</Badge>
                )}
                {r.hostel_name && <Badge variant="teal">{r.hostel_name}</Badge>}
                <span className="text-xs text-warm-muted">{formatDateTime(r.created_at)}</span>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm">{r.description}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
