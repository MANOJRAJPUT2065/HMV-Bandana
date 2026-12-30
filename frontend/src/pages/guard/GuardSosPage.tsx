import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { ListResponse, SosAlert } from "@/lib/types";
import { formatDateTime, formatEnum } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export function GuardSosPage() {
  const query = useQuery({
    queryKey: ["sos-list", "guard"],
    queryFn: () => api.get<ListResponse<SosAlert>>("/sos", { page: 1, page_size: 20 }),
    refetchInterval: 10000,
  });

  return (
    <div>
      <PageHeader
        title="Live SOS Feed"
        subtitle="Active alerts also appear instantly in the red banner above."
      />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && <EmptyState title="No SOS alerts" />}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          {query.data.items.map((a) => (
            <Card key={a.id} className="p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={statusVariant(a.status)}>{formatEnum(a.status)}</Badge>
                <span className="font-bold">{a.student_name}</span>
                {a.room_number && <Badge variant="muted">Room {a.room_number}</Badge>}
                {a.escalated && <Badge variant="danger">ESCALATED</Badge>}
              </div>
              <p className="mt-1 text-xs text-warm-muted">
                {formatDateTime(a.created_at)}
                {a.note ? ` · ${a.note}` : ""}
              </p>
              {a.resolution_note && (
                <p className="mt-1 text-xs text-teal-hover">Note: {a.resolution_note}</p>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
