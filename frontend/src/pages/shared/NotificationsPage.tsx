import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCheck } from "lucide-react";
import { api } from "@/lib/api";
import type { ListResponse, NotificationItem } from "@/lib/types";
import { formatIstDateTime } from "@/lib/time";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function NotificationsPage() {
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["notifications", page, unreadOnly],
    queryFn: () =>
      api.get<ListResponse<NotificationItem>>("/notifications", {
        page,
        page_size: 20,
        unread: unreadOnly ? true : undefined,
      }),
  });

  const markRead = useMutation({
    mutationFn: (id: number) => api.post<NotificationItem>(`/notifications/${id}/read`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const markAllRead = useMutation({
    mutationFn: () => api.post("/notifications/read-all"),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const hasUnread = (query.data?.items || []).some((n) => !n.read_at);

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Status updates for your requests and alerts."
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={unreadOnly ? "teal" : "outline"}
              onClick={() => {
                setUnreadOnly((v) => !v);
                setPage(1);
              }}
            >
              {unreadOnly ? "Showing unread" : "Unread only"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!hasUnread}
              loading={markAllRead.isPending}
              onClick={() => markAllRead.mutate()}
            >
              <CheckCheck className="h-4 w-4" />
              Mark all read
            </Button>
          </div>
        }
      />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && (
        <EmptyState title="All caught up" description="No notifications yet." />
      )}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          {query.data.items.map((n) => {
            const isRead = Boolean(n.read_at);
            return (
            <Card
              key={n.id}
              className={`p-4 transition-opacity ${isRead ? "opacity-75 bg-warm-subtle/40" : ""}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className={`text-sm ${isRead ? "font-medium" : "font-bold"}`}>
                      {n.title}
                    </h3>
                    {!isRead && <Badge variant="teal">New</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-warm-muted">{n.body}</p>
                  <p className="mt-1 text-xs text-warm-muted">{formatIstDateTime(n.created_at)}</p>
                </div>
                {!isRead && (
                  <Button
                    size="sm"
                    variant="outline"
                    loading={markRead.isPending && markRead.variables === n.id}
                    onClick={() => markRead.mutate(n.id)}
                  >
                    <Check className="h-4 w-4" />
                    Mark read
                  </Button>
                )}
              </div>
            </Card>
            );
          })}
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
