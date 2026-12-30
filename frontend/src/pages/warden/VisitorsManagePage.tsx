import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ListResponse, Visit } from "@/lib/types";
import { formatDateTime, formatEnum } from "@/lib/utils";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function VisitorsManagePage() {
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["visits", "manage", page],
    queryFn: () => api.get<ListResponse<Visit>>("/visits", { page, page_size: 20 }),
  });

  const decide = useMutation({
    mutationFn: (p: { id: number; status: "APPROVED" | "REFUSED" }) =>
      api.patch(`/visits/${p.id}`, { status: p.status }),
    onSuccess: () => {
      toast.success("Visitor request updated.");
      void qc.invalidateQueries({ queryKey: ["visits"] });
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Visitor Approvals"
        subtitle="Approving issues a 6-digit visit code to the student for gate ID verification."
      />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && <EmptyState title="No visit requests" />}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          {query.data.items.map((v) => (
            <Card key={v.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={statusVariant(v.status)}>{formatEnum(v.status)}</Badge>
                  <span className="font-bold">{v.guardian.name}</span>
                  <span className="text-warm-muted">({v.guardian.relation})</span>
                </div>
                <p className="mt-1 text-xs text-warm-muted">
                  Student: {v.student.full_name}
                  {v.student.roll_no ? ` (${v.student.roll_no})` : ""} ·{" "}
                  {formatDateTime(v.scheduled_at)} · {v.location}
                </p>
                {v.purpose && <p className="text-xs text-warm-muted">Purpose: {v.purpose}</p>}
                {v.note && <p className="text-xs text-warm-muted">Note: {v.note}</p>}
              </div>
              <div className="flex items-center gap-2">
                {v.visit_code && <Badge variant="teal">Code: {v.visit_code}</Badge>}
                {v.status === "REQUESTED" && (
                  <>
                    <Button
                      size="sm"
                      variant="teal"
                      loading={decide.isPending}
                      onClick={() => decide.mutate({ id: v.id, status: "APPROVED" })}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={decide.isPending}
                      onClick={() => decide.mutate({ id: v.id, status: "REFUSED" })}
                    >
                      Refuse
                    </Button>
                  </>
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
