import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/lib/api";
import type { DashboardSummary } from "@/lib/types";
import { formatEnum } from "@/lib/utils";
import { ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function ChiefDashboardPage() {
  const query = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: () => api.get<DashboardSummary>("/dashboard/summary"),
    refetchInterval: 30000,
  });

  if (query.isLoading) return <LoadingState />;
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;
  const d = query.data;
  if (!d) return null;

  const occupancyData = d.hostels.map((h) => ({
    hostel_name: h.hostel_name,
    occupied: h.occupied_beds,
    capacity: h.total_beds,
  }));
  const complaintsData = Object.entries(d.open_complaints_by_category).map(([category, count]) => ({
    category: formatEnum(category),
    count,
  }));
  const usage = d.usage_this_week;
  const usageData = [
    { name: "Gym bookings", count: usage.gym_bookings },
    { name: "Gym attended", count: usage.gym_attended },
    { name: "Cafe orders", count: usage.cafe_orders },
    { name: "Library issues", count: usage.library_issues },
    { name: "Reading seats", count: usage.seat_bookings },
  ];
  const sosData = d.sos_by_day.map((x) => ({ date: x.date.slice(5), count: x.count }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Chief Warden Overview"
        subtitle="Across Kirti, Pragati & Ojasvi girls' hostels."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-semibold text-warm-muted">Students Out Now</p>
          <p className="mt-1 text-3xl font-extrabold text-teal">{d.students_out_now}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-warm-muted">Late Returns Today</p>
          <p className="mt-1 text-3xl font-extrabold text-red-700">{d.late_returns_today}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-warm-muted">SOS (Last 30 Days)</p>
          <p className="mt-1 text-3xl font-extrabold text-plum">{d.sos_last_30_days}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-warm-muted">Open SOS</p>
          <p className="mt-1 text-3xl font-extrabold text-red-700">{d.sos_open}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-warm-muted">Pending Outpasses</p>
          <p className="mt-1 text-3xl font-extrabold text-plum">{d.pending_outpasses}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-warm-muted">Overdue Complaints</p>
          <p className="mt-1 text-3xl font-extrabold text-amber-700">{d.overdue_complaints}</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Occupancy per Hostel</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={occupancyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6DFD5" />
                <XAxis dataKey="hostel_name" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="occupied" fill="#5B2A86" radius={[6, 6, 0, 0]} name="Occupied" />
                <Bar dataKey="capacity" fill="#D9C6EE" radius={[6, 6, 0, 0]} name="Capacity" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Open Complaints by Category</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={complaintsData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6DFD5" />
                <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#0F9D8A" radius={[6, 6, 0, 0]} name="Open" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>SOS Alerts per Day (Last 30 Days)</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sosData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6DFD5" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#B91C1C" radius={[6, 6, 0, 0]} name="SOS" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Facility Usage This Week (Gym, Cafe &amp; Library)</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={usageData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6DFD5" />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#5B2A86" radius={[6, 6, 0, 0]} name="Uses" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
