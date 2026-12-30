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
        <Card className="col-span-2 p-4 lg:col-span-1">
          <p className="text-xs font-semibold text-warm-muted">SOS (Last 30 Days)</p>
          <p className="mt-1 text-3xl font-extrabold text-plum">{d.sos_last_30_days}</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Occupancy per Hostel</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.occupancy_by_hostel}>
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
              <BarChart data={d.open_complaints_by_category}>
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
            <CardTitle>Facility Usage This Week (Gym, Cafe &amp; Library)</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.weekly_facility_use}>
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
