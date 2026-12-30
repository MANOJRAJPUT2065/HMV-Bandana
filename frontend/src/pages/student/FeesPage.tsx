import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { FeeRecord, ListResponse } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export function FeesPage() {
  const query = useQuery({
    queryKey: ["fees", "me"],
    queryFn: async () => {
      const res = await api.get<FeeRecord[] | ListResponse<FeeRecord>>("/fees/me");
      return Array.isArray(res) ? res : res.items || [];
    },
  });

  return (
    <div>
      <PageHeader
        title="Hostel Fees"
        subtitle="Semester fee status (display only — payments are handled by the college office)."
      />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.length === 0 && <EmptyState title="No fee records yet" />}
      {query.data && query.data.length > 0 && (
        <div className="space-y-3">
          {query.data.map((f) => (
            <Card key={f.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-bold">{f.semester}</p>
                <p className="text-xs text-warm-muted">Due: {formatDate(f.due_date)}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-lg font-extrabold text-plum">
                  {formatCurrency(f.amount)}
                </span>
                <Badge variant={statusVariant(f.status)}>{f.status}</Badge>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
