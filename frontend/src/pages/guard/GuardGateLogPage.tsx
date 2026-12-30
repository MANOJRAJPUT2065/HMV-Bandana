import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { GateLog, ListResponse } from "@/lib/types";
import { formatIstDateTime } from "@/lib/time";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export function GuardGateLogPage() {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["gate-logs", page],
    queryFn: () => api.get<ListResponse<GateLog>>("/gate/logs", { page, page_size: 20 }),
  });

  return (
    <div>
      <PageHeader title="Gate Log" subtitle="Every allowed and denied QR scan and visitor check-in is recorded here." />
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && <EmptyState title="No gate scans yet" />}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-2xl border border-warm-border bg-white shadow-sm">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-warm-border bg-warm-subtle text-xs uppercase text-warm-muted">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Direction</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Time</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((log) => (
                  <tr key={log.id} className="border-b border-warm-border/60 last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-bold">{log.student?.full_name || "—"}</p>
                      <p className="text-xs text-warm-muted">{log.student?.roll_no || ""}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <Badge variant="plum">{log.direction}</Badge>
                        <Badge variant="muted">{log.kind === "VISIT" ? "Visitor" : "Outpass"}</Badge>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={statusVariant(log.result)}>{log.result}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-warm-muted">{log.reason || "—"}</td>
                    <td className="px-4 py-3 text-xs">{formatIstDateTime(log.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
