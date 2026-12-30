import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { api } from "@/lib/api";
import type { ListResponse, NotificationItem } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function NotificationsPage() {
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["notifications", page],
    queryFn: () =>
      api.get<ListResponse<NotificationItem>>("/notifications", { page, page_size: 20 }),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => api.post(`/notifications/${id}/read`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  return (
    <div>
      <PageHeader title="Notifications" subtitle="Status updates for your requests and alerts." />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && (
        <EmptyState title="All caught up" description="No notifications yet." />
      )}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          {query.data.items.map((n) => (
            <Card
              key={n.id}
              className={`p-4 transition-opacity ${n.read ? "opacity-75 bg-warm-subtle/40" : ""}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className={`text-sm ${n.read ? "font-medium" : "font-bold"}`}>
                      {n.title}
                    </h3>
                    {!n.read && <Badge variant="teal">New</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-warm-muted">{n.body}</p>
                  <p className="mt-1 text-xs text-warm-muted">{formatDateTime(n.created_at)}</p>
                </div>
                {!n.read && (
                  <Button
                    size="sm"
                    variant="outline"
                    loading={markRead.isPending}
                    onClick={() => markRead.mutate(n.id)}
                  >
                    <Check className="h-4 w-4" />
                    Mark read
                  </Button>
                )}
              </div>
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
