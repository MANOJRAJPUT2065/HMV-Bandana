import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, PhoneCall, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ListResponse, Outpass } from "@/lib/types";
import { formatDateTime, formatEnum } from "@/lib/utils";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form-controls";

export function OutpassApprovalsPage() {
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["outpasses", status, page],
    queryFn: () =>
      api.get<ListResponse<Outpass>>("/outpasses", {
        status: status || undefined,
        page,
        page_size: 20,
      }),
  });

  const decide = useMutation({
    mutationFn: (p: { id: number; decision: "APPROVE" | "REJECT"; note: string }) =>
      api.patch(`/outpasses/${p.id}/decision`, { decision: p.decision, note: p.note.trim() || null }),
    onSuccess: () => {
      toast.success("Outpass decision saved.");
      void qc.invalidateQueries({ queryKey: ["outpasses"] });
    },
  });

  const confirmGuardian = useMutation({
    mutationFn: (id: number) => api.post(`/outpasses/${id}/guardian-confirm`),
    onSuccess: () => {
      toast.success("Guardian confirmed (SMS notification logged).");
      void qc.invalidateQueries({ queryKey: ["outpasses"] });
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Outpass Approvals"
        subtitle="HOME outpasses require guardian confirmation before approval."
        action={
          <Select
            className="w-44"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="OUT">Currently Out</option>
            <option value="LATE">Late</option>
            <option value="RETURNED">Returned</option>
            <option value="">All</option>
          </Select>
        }
      />

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && (
        <EmptyState title="No outpasses in this view" />
      )}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          {query.data.items.map((op) => (
            <Card key={op.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{op.student.full_name}
                      {op.student.roll_no && (
                        <span className="ml-1 font-normal text-warm-muted">({op.student.roll_no})</span>
                      )}</span>
                    <Badge variant={statusVariant(op.status)}>{formatEnum(op.status)}</Badge>
                    <Badge variant="plum">{op.type}</Badge>
                    {op.student.hostel_name && <Badge variant="muted">{op.student.hostel_name}</Badge>}
                    {op.guardian_confirmed && <Badge variant="teal">Guardian Confirmed</Badge>}
                  </div>
                  <p className="font-medium">{op.destination}</p>
                  <p className="text-xs text-warm-muted">
                    {formatDateTime(op.start_at)} → {formatDateTime(op.end_at)} · {op.reason}
                  </p>
                  {op.eta && (
                    <p className="text-xs font-semibold text-teal-hover">
                      Safe-return ETA: {formatDateTime(op.eta)}
                    </p>
                  )}
                </div>

                {op.status === "PENDING" && (
                  <div className="flex flex-wrap items-center gap-2">
                    {op.type === "HOME" && !op.guardian_confirmed && (
                      <Button
                        size="sm"
                        variant="soft"
                        loading={confirmGuardian.isPending}
                        onClick={() => confirmGuardian.mutate(op.id)}
                      >
                        <PhoneCall className="h-4 w-4" />
                        Guardian Confirmed
                      </Button>
                    )}
                    <Input
                      placeholder="Optional note"
                      className="w-40"
                      value={notes[op.id] || ""}
                      onChange={(e) => setNotes((p) => ({ ...p, [op.id]: e.target.value }))}
                    />
                    <Button
                      size="sm"
                      variant="teal"
                      loading={decide.isPending}
                      disabled={op.type === "HOME" && !op.guardian_confirmed}
                      title={
                        op.type === "HOME" && !op.guardian_confirmed
                          ? "Confirm with the guardian first"
                          : undefined
                      }
                      onClick={() =>
                        decide.mutate({ id: op.id, decision: "APPROVE", note: notes[op.id] || "" })
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={decide.isPending}
                      onClick={() =>
                        decide.mutate({ id: op.id, decision: "REJECT", note: notes[op.id] || "" })
                      }
                    >
                      <XCircle className="h-4 w-4" />
                      Reject
                    </Button>
                  </div>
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
