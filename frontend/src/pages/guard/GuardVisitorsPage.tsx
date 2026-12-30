import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ListResponse, Visit } from "@/lib/types";
import { formatDate, formatEnum } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-controls";

export function GuardVisitorsPage() {
  const [code, setCode] = useState("");
  const [idVerified, setIdVerified] = useState(false);
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["visits", "guard"],
    queryFn: () => api.get<ListResponse<Visit>>("/visits", { page: 1, page_size: 30 }),
  });

  const checkIn = useMutation({
    mutationFn: () => api.post("/visits/check-in", { visit_code: code.trim() }),
    onSuccess: () => {
      toast.success("Guardian checked in.");
      setCode("");
      setIdVerified(false);
      void qc.invalidateQueries({ queryKey: ["visits"] });
    },
  });

  const checkOut = useMutation({
    mutationFn: (id: string) => api.post(`/visits/${id}/check-out`),
    onSuccess: () => {
      toast.success("Guardian checked out.");
      void qc.invalidateQueries({ queryKey: ["visits"] });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Visitor Check-In"
        subtitle="Verify the 6-digit code and inspect the guardian's photo ID in person (no ID numbers stored)."
      />

      <Card>
        <CardHeader>
          <CardTitle>Check In Guardian by Code</CardTitle>
          <CardDescription>Visitor lounge hours: 10:00 to 18:00.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-56">
              <Label htmlFor="visit-code">6-digit Visit Code</Label>
              <Input
                id="visit-code"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={idVerified}
                onChange={(e) => setIdVerified(e.target.checked)}
                className="h-4 w-4 accent-teal"
              />
              Photo ID checked in person
            </label>
            <Button
              variant="teal"
              disabled={code.length !== 6 || !idVerified}
              loading={checkIn.isPending}
              onClick={() => checkIn.mutate()}
            >
              Check In
            </Button>
          </div>
        </CardContent>
      </Card>

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && <EmptyState title="No visitor passes today" />}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-2">
          {query.data.items.map((v) => (
            <Card key={v.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={statusVariant(v.status)}>{formatEnum(v.status)}</Badge>
                  <span className="font-bold">{v.guardian_name}</span>
                  <span className="text-warm-muted">({v.relation})</span>
                </div>
                <p className="text-xs text-warm-muted">
                  Meeting {v.student_name} · {formatDate(v.visit_date)}
                </p>
              </div>
              {v.status === "CHECKED_IN" && (
                <Button
                  size="sm"
                  variant="outline"
                  loading={checkOut.isPending}
                  onClick={() => checkOut.mutate(v.id)}
                >
                  Check Out
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
