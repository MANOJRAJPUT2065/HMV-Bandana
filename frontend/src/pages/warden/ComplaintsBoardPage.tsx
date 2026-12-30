import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { Complaint, ComplaintStatus, ListResponse } from "@/lib/types";
import { formatDateTime, formatEnum } from "@/lib/utils";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form-controls";

export function ComplaintsBoardPage() {
  const [page, setPage] = useState(1);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["complaints", "board", page],
    queryFn: () => api.get<ListResponse<Complaint>>("/complaints", { page, page_size: 20 }),
  });

  const update = useMutation({
    mutationFn: (p: { id: string; status: ComplaintStatus; resolution_note?: string }) =>
      api.patch(`/complaints/${p.id}`, {
        status: p.status,
        resolution_note: p.resolution_note,
      }),
    onSuccess: () => {
      toast.success("Complaint updated.");
      void qc.invalidateQueries({ queryKey: ["complaints"] });
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Complaints Board"
        subtitle="Track, assign maintenance, and resolve issues within 48 hours."
      />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && <EmptyState title="No complaints" />}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          {query.data.items.map((c) => (
            <Card key={c.id} className="space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusVariant(c.status)}>{formatEnum(c.status)}</Badge>
                    <Badge variant={statusVariant(c.priority)}>{c.priority}</Badge>
                    <Badge variant="plum">{formatEnum(c.category)}</Badge>
                    {c.overdue && <Badge variant="danger">Overdue</Badge>}
                    {c.room_number && <Badge variant="muted">Room {c.room_number}</Badge>}
                  </div>
                  <p className="mt-1.5 font-medium">{c.description}</p>
                  <p className="text-xs text-warm-muted">
                    {c.student_name} · {formatDateTime(c.created_at)}
                  </p>
                </div>
                <Select
                  className="w-40"
                  value={c.status}
                  onChange={(e) =>
                    update.mutate({
                      id: c.id,
                      status: e.target.value as ComplaintStatus,
                      resolution_note: notes[c.id] || c.resolution_note || undefined,
                    })
                  }
                >
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="CLOSED">Closed</option>
                </Select>
              </div>
              <div className="flex flex-wrap gap-2">
                <Input
                  placeholder="Add resolution / maintenance note..."
                  className="max-w-md"
                  value={notes[c.id] ?? c.resolution_note ?? ""}
                  onChange={(e) => setNotes((p) => ({ ...p, [c.id]: e.target.value }))}
                />
                <Button
                  size="sm"
                  variant="teal"
                  loading={update.isPending}
                  onClick={() =>
                    update.mutate({
                      id: c.id,
                      status: c.status,
                      resolution_note: notes[c.id] || "",
                    })
                  }
                >
                  Save note
                </Button>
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
