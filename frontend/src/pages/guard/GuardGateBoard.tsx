import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlarmClock, DoorOpen, LogOut, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import type { ListResponse, Outpass, OutpassStatus } from "@/lib/types";
import { formatDateTime, formatEnum, todayIst } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Query key prefix shared by everything on the guard's gate board, so a scan can refresh it. */
export const GATE_BOARD_KEY = ["gate-board"] as const;

function istDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function useOutpasses(status: OutpassStatus) {
  return useQuery({
    queryKey: [...GATE_BOARD_KEY, status],
    queryFn: () => api.get<ListResponse<Outpass>>("/outpasses", { status, page: 1, page_size: 100 }),
    refetchInterval: 30_000,
  });
}

function OutpassRow({ op, tone }: { op: Outpass; tone: "late" | "out" | "leaving" }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 py-2.5">
      <div className="min-w-0">
        <p className="font-semibold text-warm-text">
          {op.student.full_name}
          {op.student.roll_no && (
            <span className="ml-1 text-xs font-normal text-warm-muted">({op.student.roll_no})</span>
          )}
        </p>
        <p className="text-xs text-warm-muted">
          {formatEnum(op.type)} · {op.destination}
        </p>
        {op.eta && tone !== "leaving" && (
          <p className="text-xs font-semibold text-teal-hover">
            On her way · ETA {formatDateTime(op.eta)}
          </p>
        )}
      </div>
      <div className="text-right text-xs">
        {tone === "leaving" ? (
          <p className="text-warm-muted">
            Leaves <span className="font-semibold text-warm-text">{formatDateTime(op.start_at)}</span>
          </p>
        ) : (
          <p className="text-warm-muted">
            Out since <span className="font-semibold text-warm-text">{formatDateTime(op.out_at)}</span>
          </p>
        )}
        <p className={tone === "late" ? "font-bold text-red-700" : "text-warm-muted"}>
          Back by {formatDateTime(op.end_at)}
        </p>
      </div>
    </li>
  );
}

function Section({
  title,
  icon,
  badge,
  items,
  loading,
  error,
  empty,
  tone,
}: {
  title: string;
  icon: ReactNode;
  badge: "danger" | "plum" | "teal";
  items: Outpass[];
  loading: boolean;
  error: boolean;
  empty: string;
  tone: "late" | "out" | "leaving";
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {title}
          <Badge variant={badge}>{loading ? "…" : items.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="text-sm text-red-700">Couldn't load this list.</p>
        ) : loading ? (
          <p className="text-sm text-warm-muted">Loading…</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-warm-muted">{empty}</p>
        ) : (
          <ul className="divide-y divide-warm-border">
            {items.map((op) => (
              <OutpassRow key={op.id} op={op} tone={tone} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Live view of the guard's own hostel: who is late, who is out and who leaves today. */
export function GuardGateBoard() {
  const late = useOutpasses("LATE");
  const out = useOutpasses("OUT");
  const approved = useOutpasses("APPROVED");
  const today = todayIst();
  const leavingToday = (approved.data?.items ?? [])
    .filter((op) => istDate(op.start_at) <= today && istDate(op.end_at) >= today)
    .sort((a, b) => a.start_at.localeCompare(b.start_at));
  const byReturn = (a: Outpass, b: Outpass) => a.end_at.localeCompare(b.end_at);
  const refreshing = late.isFetching || out.isFetching || approved.isFetching;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-warm-text">Gate status</h2>
        <Button
          size="sm"
          variant="outline"
          loading={refreshing}
          onClick={() => {
            void late.refetch();
            void out.refetch();
            void approved.refetch();
          }}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>
      <Section
        title="Late — not back yet"
        icon={<AlarmClock className="h-5 w-5 text-red-700" />}
        badge="danger"
        items={[...(late.data?.items ?? [])].sort(byReturn)}
        loading={late.isLoading}
        error={late.isError}
        empty="No late returns."
        tone="late"
      />
      <Section
        title="Out now"
        icon={<LogOut className="h-5 w-5 text-plum" />}
        badge="plum"
        items={[...(out.data?.items ?? [])].sort(byReturn)}
        loading={out.isLoading}
        error={out.isError}
        empty="Everyone is inside the hostel."
        tone="out"
      />
      <Section
        title="Approved to leave today"
        icon={<DoorOpen className="h-5 w-5 text-teal-hover" />}
        badge="teal"
        items={leavingToday}
        loading={approved.isLoading}
        error={approved.isError}
        empty="No approved outpasses for today."
        tone="leaving"
      />
    </div>
  );
}

/** Outpass details under a scan result, so the guard can check destination and return time. */
export function ScanOutpassDetails({ outpassId }: { outpassId: number }) {
  const query = useQuery({
    queryKey: [...GATE_BOARD_KEY, "detail", outpassId],
    queryFn: () => api.get<Outpass>(`/outpasses/${outpassId}`),
  });
  if (!query.data) return null;
  const op = query.data;
  return (
    <div className="mt-2 grid gap-x-4 gap-y-0.5 text-sm text-warm-text sm:grid-cols-2">
      <p>
        <span className="text-warm-muted">Type:</span> {formatEnum(op.type)}
      </p>
      <p>
        <span className="text-warm-muted">Status:</span> {formatEnum(op.status)}
      </p>
      <p>
        <span className="text-warm-muted">Destination:</span> {op.destination}
      </p>
      <p>
        <span className="text-warm-muted">Back by:</span> {formatDateTime(op.end_at)}
      </p>
    </div>
  );
}
