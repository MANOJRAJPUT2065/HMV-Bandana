import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ListResponse, SosAlert, SosStatus } from "@/lib/types";
import { formatIstDateTime } from "@/lib/time";
import { formatEnum } from "@/lib/utils";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form-controls";

type SosAction = "ACKNOWLEDGED" | "RESOLVED";

export function GuardSosPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<SosStatus | "">("");
  const [notes, setNotes] = useState<Record<number, string>>({});

  const query = useQuery({
    queryKey: ["sos-list", "guard", page, status],
    queryFn: () =>
      api.get<ListResponse<SosAlert>>("/sos", {
        page,
        page_size: 20,
        status: status || undefined,
      }),
    refetchInterval: 10000,
  });

  const updateSos = useMutation({
    mutationFn: (payload: { id: number; status: SosAction; note: string }) =>
      api.patch<SosAlert>(`/sos/${payload.id}`, {
        status: payload.status,
        note: payload.note || null,
      }),
    onSuccess: (_res, vars) => {
      toast.success("SOS status updated.");
      setNotes((p) => {
        const next = { ...p };
        delete next[vars.id];
        return next;
      });
      void qc.invalidateQueries({ queryKey: ["sos-list"] });
      void qc.invalidateQueries({ queryKey: ["sos-live"] });
    },
  });

  return (
    <div>
      <PageHeader
        title="Live SOS Feed"
        subtitle="Active alerts also appear instantly in the red banner above."
        action={
          <Select
            aria-label="Filter by status"
            className="w-44"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as SosStatus | "");
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="OPEN">Open</option>
            <option value="ACKNOWLEDGED">Acknowledged</option>
            <option value="RESOLVED">Resolved</option>
          </Select>
        }
      />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && <EmptyState title="No SOS alerts" />}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          {query.data.items.map((a) => {
            const busy = updateSos.isPending && updateSos.variables?.id === a.id;
            return (
              <Card key={a.id} className="p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={statusVariant(a.status)}>{formatEnum(a.status)}</Badge>
                  <span className="font-bold">
                    {a.student?.full_name || "Student"}
                    {a.student?.roll_no ? ` (${a.student.roll_no})` : ""}
                  </span>
                  {a.room_label && <Badge variant="muted">{a.room_label}</Badge>}
                  {a.escalated && <Badge variant="danger">ESCALATED</Badge>}
                </div>
                <p className="mt-1 text-xs text-warm-muted">
                  {formatIstDateTime(a.created_at)}
                  {a.note ? ` · ${a.note}` : ""}
                </p>
                {a.acknowledged_at && (
                  <p className="mt-1 text-xs text-teal-hover">
                    Acknowledged {formatIstDateTime(a.acknowledged_at)}
                    {a.acknowledge_note ? ` · ${a.acknowledge_note}` : ""}
                  </p>
                )}
                {a.resolved_at && (
                  <p className="mt-1 text-xs text-teal-hover">
                    Resolved {formatIstDateTime(a.resolved_at)}
                    {a.resolve_note ? ` · ${a.resolve_note}` : ""}
                  </p>
                )}
                {a.status !== "RESOLVED" && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Input
                      placeholder="Action note..."
                      className="w-52"
                      maxLength={500}
                      value={notes[a.id] || ""}
                      onChange={(e) => setNotes((p) => ({ ...p, [a.id]: e.target.value }))}
                    />
                    {a.status === "OPEN" && (
                      <Button
                        size="sm"
                        variant="teal"
                        loading={busy}
                        onClick={() =>
                          updateSos.mutate({
                            id: a.id,
                            status: "ACKNOWLEDGED",
                            note: notes[a.id]?.trim() || "Responding now",
                          })
                        }
                      >
                        Acknowledge
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="danger"
                      loading={busy}
                      onClick={() =>
                        updateSos.mutate({
                          id: a.id,
                          status: "RESOLVED",
                          note: notes[a.id]?.trim() || "Student is safe",
                        })
                      }
                    >
                      Resolve
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
          <Card className="p-3">
            <Pagination
              page={query.data.page}
              pageSize={query.data.page_size}
              total={query.data.total}
              onPageChange={setPage}
            />
          </Card>
        </div>
      )}
    </div>
  );
}
