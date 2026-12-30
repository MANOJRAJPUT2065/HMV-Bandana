import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pin } from "lucide-react";
import { api } from "@/lib/api";
import type { ListResponse, Notice } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export function NoticesPage() {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["notices", page],
    queryFn: () => api.get<ListResponse<Notice>>("/notices", { page, page_size: 20 }),
  });

  return (
    <div>
      <PageHeader title="Notices" subtitle="Important announcements from your warden & college office." />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && <EmptyState title="No active notices" />}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          {query.data.items.map((n) => (
            <Card key={n.id} className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                {n.pinned && (
                  <Badge variant="plum">
                    <Pin className="h-3 w-3" />
                    Pinned
                  </Badge>
                )}
                <Badge variant="muted">{n.hostel_id == null ? "All Hostels" : "Your Hostel"}</Badge>
                <span className="text-xs text-warm-muted">
                  {formatDateTime(n.created_at)} · {n.author_name}
                </span>
              </div>
              <h3 className="mt-2 text-base font-bold">{n.title}</h3>
              <p className="mt-1 whitespace-pre-line text-sm text-warm-muted">{n.body}</p>
              {n.expires_at && (
                <p className="mt-2 text-xs text-warm-muted">Valid until {formatDate(n.expires_at)}</p>
              )}
            </Card>
          ))}
          <Pagination
            page={query.data.page}
            pageSize={query.data.page_size}
            total={query.data.total}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
