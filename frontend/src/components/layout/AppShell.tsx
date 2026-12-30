import { useEffect, useState, type ReactNode } from "react";
import { HmvLogo } from "@/components/brand/HmvLogo";
import { NavLink, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  BookOpen,
  Building2,
  ClipboardCheck,
  Coffee,
  CreditCard,
  Dumbbell,
  FileWarning,
  HeartPulse,
  Home,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  PhoneCall,
  QrCode,
  ScrollText,
  Settings,
  ShieldAlert,
  User,
  Users,
  UtensilsCrossed,
  Wrench,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { roleLabel, useAuth } from "@/lib/auth";
import type { Facility, Role } from "@/lib/types";
import { cn, formatEnum } from "@/lib/utils";
import { Badge } from "../ui/badge";
import { SosButton } from "../sos/SosButton";
import { LiveSosBanner } from "../sos/LiveSosBanner";

/** GET /notifications/unread-count */
interface UnreadCount {
  unread: number;
}

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

function getNavItems(role: Role, facility?: Facility | null): NavItem[] {
  if (role === "STUDENT") {
    return [
      { to: "/student", label: "Home", icon: Home, end: true },
      { to: "/student/outpass", label: "Outpass", icon: QrCode },
      { to: "/student/visitors", label: "Visitors", icon: Users },
      { to: "/student/mess", label: "Mess", icon: UtensilsCrossed },
      { to: "/student/cafe", label: "Cafe", icon: Coffee },
      { to: "/student/gym", label: "Gym", icon: Dumbbell },
      { to: "/student/library", label: "Library", icon: BookOpen },
      { to: "/student/health", label: "Health & Care", icon: HeartPulse },
      { to: "/student/complaints", label: "Complaints", icon: Wrench },
      { to: "/student/reports", label: "Confidential Report", icon: FileWarning },
      { to: "/student/notices", label: "Notices", icon: Megaphone },
      { to: "/student/fees", label: "Fees", icon: CreditCard },
      { to: "/emergency-contacts", label: "Emergency Contacts", icon: PhoneCall },
      { to: "/profile", label: "Profile", icon: User },
    ];
  }
  if (role === "WARDEN") {
    return [
      { to: "/warden", label: "Dashboard", icon: LayoutDashboard, end: true },
      { to: "/warden/rooms", label: "Rooms & Beds", icon: Building2 },
      { to: "/warden/students", label: "Students", icon: Users },
      { to: "/warden/outpasses", label: "Outpasses", icon: QrCode },
      { to: "/warden/roll-call", label: "Roll Call", icon: ClipboardCheck },
      { to: "/warden/visitors", label: "Visitors", icon: User },
      { to: "/warden/complaints", label: "Complaints", icon: Wrench },
      { to: "/warden/notices", label: "Notices", icon: Megaphone },
      { to: "/warden/fees", label: "Fees", icon: CreditCard },
      { to: "/emergency-contacts", label: "Contacts", icon: PhoneCall },
    ];
  }
  if (role === "GUARD") {
    return [
      { to: "/guard", label: "Scan QR", icon: QrCode, end: true },
      { to: "/guard/logs", label: "Gate Log", icon: ScrollText },
      { to: "/guard/visitors", label: "Visitors", icon: Users },
      { to: "/guard/sos", label: "Live SOS", icon: ShieldAlert },
      { to: "/emergency-contacts", label: "Contacts", icon: PhoneCall },
    ];
  }
  if (role === "CHIEF_WARDEN") {
    return [
      { to: "/chief", label: "Dashboard", icon: LayoutDashboard, end: true },
      { to: "/warden/rooms", label: "Rooms", icon: Building2 },
      { to: "/chief/users", label: "Users", icon: Users },
      { to: "/warden/outpasses", label: "Outpasses", icon: QrCode },
      { to: "/warden/roll-call", label: "Roll Call", icon: ClipboardCheck },
      { to: "/warden/visitors", label: "Visitors", icon: User },
      { to: "/warden/complaints", label: "Complaints", icon: Wrench },
      { to: "/chief/reports", label: "Confidential Reports", icon: FileWarning },
      { to: "/warden/notices", label: "Notices", icon: Megaphone },
      { to: "/warden/fees", label: "Fees", icon: CreditCard },
      { to: "/chief/settings", label: "Settings", icon: Settings },
      { to: "/emergency-contacts", label: "Contacts", icon: PhoneCall },
    ];
  }
  return [
    {
      to: "/staff",
      label: facility ? `${formatEnum(facility)} Board` : "Facility Board",
      icon: LayoutDashboard,
      end: true,
    },
    { to: "/emergency-contacts", label: "Emergency Contacts", icon: PhoneCall },
    { to: "/profile", label: "Profile", icon: User },
  ];
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [offline, setOffline] = useState(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const notifQuery = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: () => api.get<UnreadCount>("/notifications/unread-count", undefined, true),
    enabled: Boolean(user),
    refetchInterval: 30000,
  });

  if (!user) return <>{children}</>;

  const navItems = getNavItems(user.role, user.facility);
  const unread = notifQuery.data?.unread ?? 0;
  const mobileBottom = navItems.slice(0, 4);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-warm-bg text-warm-text">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-warm-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="tap-target flex items-center justify-center rounded-xl hover:bg-warm-subtle lg:hidden"
            >
              {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <HmvLogo className="h-9 w-9 md:h-10 md:w-10" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-plum md:text-base">
                HMV Hostel Hub · Hans Raj Mahila Maha Vidyalaya, Jalandhar
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-warm-muted">
                <span>{user.full_name}</span>
                <span>·</span>
                <span>{roleLabel(user.role)}</span>
                {user.facility && <Badge variant="teal">{formatEnum(user.facility)}</Badge>}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {user.hostel_name && (
              <Badge variant="plum" className="hidden sm:inline-flex">
                {user.hostel_name}
              </Badge>
            )}
            <NavLink
              to="/notifications"
              aria-label="Notifications"
              className="tap-target relative flex items-center justify-center rounded-xl border border-warm-border bg-white hover:bg-warm-subtle"
            >
              <Bell className="h-5 w-5 text-warm-text" />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-700 px-1 text-[10px] font-bold text-white">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </NavLink>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              className="tap-target hidden items-center gap-1.5 rounded-xl border border-warm-border bg-white px-3 text-xs font-semibold hover:bg-warm-subtle sm:flex"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setDrawerOpen(false)}
          />
          <nav className="relative flex h-full w-72 max-w-[82vw] flex-col bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-warm-border pb-3">
              <div className="flex items-center gap-2">
                <HmvLogo className="h-9 w-9" />
                <div>
                <p className="text-sm font-bold text-plum">HMV Hostel Hub</p>
                {user.hostel_name && (
                  <Badge variant="plum" className="mt-1">
                    {user.hostel_name} Hostel
                  </Badge>
                )}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                className="tap-target flex items-center justify-center rounded-xl hover:bg-warm-subtle"
                onClick={() => setDrawerOpen(false)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-plum text-white"
                          : "text-warm-text hover:bg-plum-soft hover:text-plum",
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-warm-border text-sm font-semibold text-red-700 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </nav>
        </div>
      )}

      {/* Main layout */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 py-5 pb-24 lg:pb-8">
        <aside className="hidden w-60 shrink-0 lg:block">
          <nav className="sticky top-20 space-y-1 rounded-2xl border border-warm-border bg-white p-3 shadow-sm">
            {user.hostel_name && (
              <div className="mb-2 border-b border-warm-border px-2 pb-2">
                <Badge variant="plum">{user.hostel_name} Hostel</Badge>
              </div>
            )}
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      "flex min-h-[42px] items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-plum text-white"
                        : "text-warm-text hover:bg-plum-soft hover:text-plum",
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">
          {offline && (
            <div
              role="status"
              className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-900"
            >
              You are offline. Changes are paused — emergency call links still work.
            </div>
          )}
          <LiveSosBanner />
          {children}
        </main>
      </div>

      {/* Footer */}
      <footer className="border-t border-warm-border bg-white/80 py-3 pb-20 text-center text-xs text-warm-muted lg:pb-3">
        Student project · not an official HMV system
      </footer>

      {/* Mobile bottom bar */}
      <nav
        aria-label="Quick navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex border-t border-warm-border bg-white/95 backdrop-blur lg:hidden"
      >
        {mobileBottom.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold",
                  isActive ? "text-plum" : "text-warm-muted",
                )
              }
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-[72px]">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Floating SOS button on every student screen */}
      {user.role === "STUDENT" && <SosButton />}
    </div>
  );
}
