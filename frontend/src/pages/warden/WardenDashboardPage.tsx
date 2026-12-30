import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Clock, ShieldAlert, Users, Wrench } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Complaint, DashboardSummary, ListResponse, Outpass, SosAlert } from "@/lib/types";
import { formatDateTime, formatEnum } from "@/lib/utils";
import { PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function WardenDashboardPage() {
  const { user } = useAuth();
  const outNow = useQuery({
    queryKey: ["outpasses", "OUT"],
    queryFn: () => api.get<ListResponse<Outpass>>("/outpasses", { status: "OUT", page: 1, page_size: 10 }, true),
  });
  const late = useQuery({
    queryKey: ["outpasses", "LATE"],
    queryFn: () => api.get<ListResponse<Outpass>>("/outpasses", { status: "LATE", page: 1, page_size: 10 }, true),
  });
  const complaints = useQuery({
    queryKey: ["complaints", "OPEN"],
    queryFn: () => api.get<ListResponse<Complaint>>("/complaints", { status: "OPEN", page: 1, page_size: 10 }, true),
  });
  const sos = useQuery({
    queryKey: ["sos-list", "warden", "OPEN"],
    queryFn: () =>
      api.get<ListResponse<SosAlert>>("/sos", { status: "OPEN", page: 1, page_size: 5 }, true),
    refetchInterval: 10_000,
  });
  const summary = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: () => api.get<DashboardSummary>("/dashboard/summary", undefined, true),
    refetchInterval: 60_000,
  });

  // A warden's summary is scoped to her own hostel; fall back to the list totals if it fails.
  const mine =
    summary.data?.hostels.find((h) => h.hostel_id === user?.hostel_id) ?? summary.data?.hostels[0];
  const stats = [
    { label: "Students Out Now", value: mine?.out_now ?? outNow.data?.total ?? "—", icon: Users, to: "/warden/outpasses", tone: "text-teal" },
    { label: "Late Returns Today", value: mine?.late_today ?? late.data?.total ?? "—", icon: Clock, to: "/warden/outpasses", tone: "text-red-700" },
    { label: "Open Complaints", value: mine?.open_complaints ?? complaints.data?.total ?? "—", icon: Wrench, to: "/warden/complaints", tone: "text-amber-700" },
    { label: "Open SOS", value: mine?.open_sos ?? sos.data?.total ?? "—", icon: ShieldAlert, to: "/warden", tone: "text-plum" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${user?.hostel_name || "Hostel"} Warden Dashboard`}
        subtitle="Live safety status, students currently out, and pending actions."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Link key={s.label} to={s.to}>
              <Card className="p-4 transition hover:border-plum-border">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-warm-muted">{s.label}</p>
                  <Icon className={`h-5 w-5 ${s.tone}`} />
                </div>
                <p className="mt-2 text-3xl font-extrabold text-warm-text">{s.value}</p>
              </Card>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Currently Out &amp; Late</CardTitle>
            <Link to="/warden/outpasses" className="text-xs font-semibold text-plum hover:underline">
              All outpasses
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {[...(late.data?.items || []), ...(outNow.data?.items || [])].slice(0, 6).map((op) => (
              <div key={op.id} className="flex items-center justify-between rounded-xl border border-warm-border p-3 text-sm">
                <div>
                  <p className="font-bold">{op.student.full_name}</p>
                  <p className="text-xs text-warm-muted">
                    {op.destination} · back {formatDateTime(op.end_at)}
                  </p>
                  {op.eta && <p className="text-xs font-semibold text-teal-hover">ETA: {formatDateTime(op.eta)}</p>}
                </div>
                <Badge variant={statusVariant(op.status)}>{formatEnum(op.status)}</Badge>
              </div>
            ))}
            {(late.data?.items.length || 0) + (outNow.data?.items.length || 0) === 0 && (
              <p className="text-sm text-warm-muted">Everyone is inside the hostel.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent Open Complaints</CardTitle>
            <Link to="/warden/complaints" className="text-xs font-semibold text-plum hover:underline">
              Manage board
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {(complaints.data?.items || []).slice(0, 6).map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-warm-border p-3 text-sm">
                <div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={statusVariant(c.priority)}>{c.priority}</Badge>
                    <span className="font-bold">{formatEnum(c.category)}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-warm-muted line-clamp-1">{c.description}</p>
                </div>
                {c.is_overdue && <Badge variant="danger">Overdue</Badge>}
              </div>
            ))}
            {(complaints.data?.items.length || 0) === 0 && (
              <p className="text-sm text-warm-muted">No open complaints.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
