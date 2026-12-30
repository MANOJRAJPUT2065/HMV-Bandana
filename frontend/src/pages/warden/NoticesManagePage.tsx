import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pin, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { toIstIso, todayIstDate } from "@/lib/time";
import type { ListResponse, Notice } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/form-controls";

export function NoticesManagePage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const [expiresAt, setExpiresAt] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const query = useQuery({
    queryKey: ["notices", "manage"],
    queryFn: () => api.get<ListResponse<Notice>>("/notices", {
        include_expired: true,
        page: 1,
        page_size: 50,
      }),
  });

  const create = useMutation({
    mutationFn: () =>
      api.post("/notices", {
        title: title.trim(),
        body: body.trim(),
        pinned,
        // End of the chosen day in India time.
        expires_at: expiresAt ? toIstIso(`${expiresAt}T23:59`) : null,
      }),
    onSuccess: () => {
      toast.success("Notice published.");
      setTitle("");
      setBody("");
      setPinned(false);
      setExpiresAt("");
      void qc.invalidateQueries({ queryKey: ["notices"] });
    },
  });

  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/notices/${id}`),
    onSuccess: () => {
      toast.success("Notice deleted.");
      setDeleteId(null);
      void qc.invalidateQueries({ queryKey: ["notices"] });
    },
  });

  const togglePin = useMutation({
    mutationFn: (n: Notice) => api.patch<Notice>(`/notices/${n.id}`, { pinned: !n.pinned }),
    onSuccess: (n) => {
      toast.success(n.pinned ? "Notice pinned." : "Notice unpinned.");
      void qc.invalidateQueries({ queryKey: ["notices"] });
    },
  });

  // Wardens may only edit notices of their own hostel (not all-hostel notices).
  const canEdit = (n: Notice) => user?.role !== "WARDEN" || n.hostel_id === user.hostel_id;
  const isExpired = (n: Notice) =>
    Boolean(n.expires_at && new Date(n.expires_at).getTime() <= Date.now());

  return (
    <div className="space-y-6">
      <PageHeader title="Manage Notices" subtitle="Pin important updates with an optional expiry date." />

      <Card>
        <CardHeader>
          <CardTitle>Post New Notice</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label htmlFor="n-title">Title</Label>
            <Input id="n-title" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="n-body">Message</Label>
            <Textarea id="n-body" value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="h-4 w-4 accent-plum"
              />
              Pin to top
            </label>
            <div className="w-48">
              <Label htmlFor="n-exp" className="text-xs">
                Expires on (optional)
              </Label>
              <Input
                id="n-exp"
                type="date"
                min={todayIstDate()}
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </div>
          </div>
          <Button
            disabled={title.trim().length < 3 || body.trim().length < 3}
            loading={create.isPending}
            onClick={() => create.mutate()}
          >
            Publish Notice
          </Button>
        </CardContent>
      </Card>

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && <EmptyState title="No notices yet" />}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          {query.data.items.map((n) => (
            <Card key={n.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold">{n.title}</h3>
                  {n.pinned && (
                    <Badge variant="plum">
                      <Pin className="h-3 w-3" />
                      Pinned
                    </Badge>
                  )}
                  <Badge variant="muted">{n.hostel_id === null ? "All hostels" : "Hostel"}</Badge>
                  {isExpired(n) && <Badge variant="danger">Expired</Badge>}
                </div>
                <p className="mt-1 text-sm text-warm-muted">{n.body}</p>
                <p className="mt-1 text-xs text-warm-muted">
                  By {n.author_name} · {formatDate(n.created_at)}
                </p>
                {n.expires_at && (
                  <p className="mt-1 text-xs text-warm-muted">
                    Expires: {formatDate(n.expires_at)}
                  </p>
                )}
              </div>
              {canEdit(n) && (
                <div className="flex gap-2">
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label={n.pinned ? "Unpin notice" : "Pin notice"}
                    loading={togglePin.isPending && togglePin.variables?.id === n.id}
                    onClick={() => togglePin.mutate(n)}
                  >
                    <Pin className={`h-4 w-4 ${n.pinned ? "text-plum" : "text-warm-muted"}`} />
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label="Delete notice"
                    onClick={() => setDeleteId(n.id)}
                  >
                    <Trash2 className="h-4 w-4 text-red-700" />
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleteId !== null}
        title="Delete this notice?"
        description="Students will no longer see it."
        confirmLabel="Delete"
        loading={remove.isPending}
        onCancel={() => setDeleteId(null)}
        onConfirm={() => deleteId !== null && remove.mutate(deleteId)}
      />
    </div>
  );
}
