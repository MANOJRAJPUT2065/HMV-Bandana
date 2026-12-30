import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  Coffee,
  Dumbbell,
  FileWarning,
  HeartPulse,
  Megaphone,
  QrCode,
  Users,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { ListResponse, MessMenu, Notice, Outpass } from "@/lib/types";
import { formatInTimeZone } from "date-fns-tz";
import { formatEnum, todayIst, weekStartIst } from "@/lib/utils";
import { formatIstDateTime, IST_TZ } from "@/lib/time";
import { LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const QUICK_ACTIONS = [
  { to: "/student/outpass", label: "Outpass", icon: QrCode, color: "bg-plum-soft text-plum" },
  { to: "/student/visitors", label: "Visitors", icon: Users, color: "bg-teal-soft text-teal-hover" },
  { to: "/student/mess", label: "Mess", icon: UtensilsCrossed, color: "bg-amber-50 text-amber-800" },
  { to: "/student/cafe", label: "Cafe", icon: Coffee, color: "bg-orange-50 text-orange-800" },
  { to: "/student/gym", label: "Gym", icon: Dumbbell, color: "bg-emerald-50 text-emerald-800" },
  { to: "/student/library", label: "Library", icon: BookOpen, color: "bg-sky-50 text-sky-800" },
  { to: "/student/health", label: "Health & Care", icon: HeartPulse, color: "bg-rose-50 text-rose-800" },
  { to: "/student/complaints", label: "Complaints", icon: Wrench, color: "bg-slate-100 text-slate-800" },
  { to: "/student/reports", label: "Safe Report", icon: FileWarning, color: "bg-red-50 text-red-800" },
];

export function StudentHomePage() {
  const { user } = useAuth();
  const outpassQuery = useQuery({
    queryKey: ["outpasses", "mine", "home"],
    queryFn: () =>
      api.get<ListResponse<Outpass>>("/outpasses", { mine: true, page: 1, page_size: 3 }, true),
  });
  const noticesQuery = useQuery({
    queryKey: ["notices", "home"],
    queryFn: () => api.get<ListResponse<Notice>>("/notices", { page: 1, page_size: 3 }, true),
  });
  const messQuery = useQuery({
    queryKey: ["mess-menu", user?.hostel_id, weekStartIst()],
    queryFn: () =>
      api.get<MessMenu>(
        "/mess/menu",
        { hostel_id: user?.hostel_id || undefined, week_start: weekStartIst() },
        true,
      ),
    enabled: Boolean(user),
  });

  const activeOutpass = outpassQuery.data?.items.find((o) =>
    ["PENDING", "APPROVED", "OUT", "LATE"].includes(o.status),
  );
  // day_of_week: 0 = Monday (ISO weekday "i" is 1 = Monday).
  const todayDow = Number(formatInTimeZone(new Date(), IST_TZ, "i")) - 1;
  const today = todayIst();
  const todayMenu =
    messQuery.data?.days.find((d) => d.date === today) ||
    messQuery.data?.days.find((d) => d.day_of_week === todayDow);

  return (
    <div>
      <PageHeader
        title={`Hello, ${user?.full_name.split(" ")[0] || "Student"}`}
        subtitle={`${user?.hostel_name ? `${user.hostel_name} Hostel` : "HMV Hostel"} · Quick access to safety & daily campus life`}
      />

      {/* Quick actions */}
      <div className="mb-6 grid grid-cols-3 gap-2.5 sm:grid-cols-5 lg:grid-cols-9">
        {QUICK_ACTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex min-h-[80px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-warm-border bg-white p-2 text-center shadow-sm transition hover:border-plum-border hover:bg-plum-soft/40"
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.color}`}>
                <Icon className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-semibold leading-tight text-warm-text">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* My Outpass */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>My Outpass</CardTitle>
            <Link to="/student/outpass" className="text-xs font-semibold text-plum hover:underline">
              Manage
            </Link>
          </CardHeader>
          <CardContent>
            {outpassQuery.isLoading ? (
              <LoadingState />
            ) : activeOutpass ? (
              <div className="space-y-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={statusVariant(activeOutpass.status)}>
                    {formatEnum(activeOutpass.status)}
                  </Badge>
                  <Badge variant="plum">{activeOutpass.type}</Badge>
                </div>
                <p className="font-bold">{activeOutpass.destination}</p>
                <p className="text-xs text-warm-muted">
                  {formatIstDateTime(activeOutpass.start_at)} →{" "}
                  {formatIstDateTime(activeOutpass.end_at)}
                </p>
                <Link
                  to="/student/outpass"
                  className="inline-flex min-h-[40px] items-center rounded-xl bg-teal px-3 text-xs font-semibold text-white hover:bg-teal-hover"
                >
                  Open Gate QR / Details
                </Link>
              </div>
            ) : (
              <div className="text-sm text-warm-muted">
                No active outpass.{" "}
                <Link to="/student/outpass" className="font-semibold text-plum hover:underline">
                  Apply now
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Today's Mess Menu */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Today&apos;s Mess Menu</CardTitle>
            <Link to="/student/mess" className="text-xs font-semibold text-plum hover:underline">
              Full menu
            </Link>
          </CardHeader>
          <CardContent>
            {messQuery.isLoading ? (
              <LoadingState />
            ) : todayMenu ? (
              <dl className="grid grid-cols-2 gap-2.5 text-sm">
                {(["breakfast", "lunch", "snacks", "dinner"] as const).map((meal) => (
                  <div key={meal} className="rounded-xl bg-warm-subtle p-2.5">
                    <dt className="text-[11px] font-bold uppercase text-plum">{meal}</dt>
                    <dd className="mt-0.5 text-xs text-warm-text">{todayMenu[meal] || "—"}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-warm-muted">Menu will appear once published by mess staff.</p>
            )}
          </CardContent>
        </Card>

        {/* Notices */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-plum" />
              Latest Notices
            </CardTitle>
            <Link to="/student/notices" className="text-xs font-semibold text-plum hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {noticesQuery.isLoading ? (
              <LoadingState />
            ) : noticesQuery.data?.items.length ? (
              noticesQuery.data.items.map((n) => (
                <div key={n.id} className="rounded-xl border border-warm-border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold">{n.title}</p>
                    {n.pinned && <Badge variant="plum">Pinned</Badge>}
                    {n.hostel_id != null && <Badge variant="muted">Your Hostel</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-warm-muted line-clamp-2">{n.body}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-warm-muted">No active notices right now.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
