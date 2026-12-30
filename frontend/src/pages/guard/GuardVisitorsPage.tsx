import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import type { ListResponse, Visit, VisitStatus } from "@/lib/types";
import { formatIstDateTime } from "@/lib/time";
import { formatEnum } from "@/lib/utils";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-controls";

export function GuardVisitorsPage() {
  const [code, setCode] = useState("");
  const [idVerified, setIdVerified] = useState(false);
  const [checkInError, setCheckInError] = useState<string | null>(null);
  const [status, setStatus] = useState<VisitStatus | "">("");
  const [page, setPage] = useState(1);
  const [refusing, setRefusing] = useState<number | null>(null);
  const [refuseNote, setRefuseNote] = useState("");
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["visits", "guard", page, status],
    queryFn: () =>
      api.get<ListResponse<Visit>>("/visits", {
        today: true,
        status: status || undefined,
        page,
        page_size: 30,
      }),
    refetchInterval: 30000,
  });

  const checkIn = useMutation({
    mutationFn: () => api.post<Visit>("/visits/check-in", { visit_code: code.trim() }),
    onMutate: () => setCheckInError(null),
    onSuccess: (visit) => {
      toast.success(
        `${visit.guardian.name} checked in to meet ${visit.student.full_name}.`,
      );
      setCode("");
      setIdVerified(false);
      void qc.invalidateQueries({ queryKey: ["visits"] });
      void qc.invalidateQueries({ queryKey: ["gate-logs"] });
    },
    onError: (err) => {
      // Refusals come back as 400 with a code; the server already logged them.
      setCheckInError(err instanceof ApiError ? err.message : "Check-in failed.");
      void qc.invalidateQueries({ queryKey: ["gate-logs"] });
    },
  });

  const checkOut = useMutation({
    mutationFn: (id: number) => api.post<Visit>(`/visits/${id}/check-out`),
    onSuccess: () => {
      toast.success("Guardian checked out.");
      void qc.invalidateQueries({ queryKey: ["visits"] });
    },
  });

  const refuse = useMutation({
    mutationFn: (payload: { id: number; note: string }) =>
      api.patch<Visit>(`/visits/${payload.id}`, { status: "REFUSED", note: payload.note }),
    onSuccess: () => {
      toast.success("Visitor refused and logged.");
      setRefusing(null);
      setRefuseNote("");
      void qc.invalidateQueries({ queryKey: ["visits"] });
      void qc.invalidateQueries({ queryKey: ["gate-logs"] });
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
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, ""));
                  setCheckInError(null);
                }}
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
          {checkInError && (
            <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm font-medium text-red-800">
              {checkInError}
            </p>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-warm-text">Today's visitors</h2>
        <Select
          aria-label="Filter by status"
          className="w-44"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as VisitStatus | "");
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          <option value="APPROVED">Approved</option>
          <option value="CHECKED_IN">Checked in</option>
          <option value="CHECKED_OUT">Checked out</option>
          <option value="REFUSED">Refused</option>
        </Select>
      </div>

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && <EmptyState title="No visitor passes today" />}
      {query.data && query.data.items.length > 0 && (
        <div className="space-y-2">
          {query.data.items.map((v) => (
            <Card key={v.id} className="space-y-2 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusVariant(v.status)}>{formatEnum(v.status)}</Badge>
                    <span className="font-bold">{v.guardian.name}</span>
                    <span className="text-warm-muted">({v.guardian.relation})</span>
                  </div>
                  <p className="text-xs text-warm-muted">
                    Meeting {v.student.full_name}
                    {v.student.roll_no ? ` (${v.student.roll_no})` : ""} ·{" "}
                    {formatIstDateTime(v.scheduled_at)}
                    {v.location ? ` · ${v.location}` : ""}
                  </p>
                  {v.note && <p className="text-xs text-warm-muted">Note: {v.note}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {v.status === "APPROVED" && refusing !== v.id && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRefusing(v.id);
                        setRefuseNote("");
                      }}
                    >
                      Refuse
                    </Button>
                  )}
                  {v.status === "CHECKED_IN" && (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={checkOut.isPending && checkOut.variables === v.id}
                      onClick={() => checkOut.mutate(v.id)}
                    >
                      Check Out
                    </Button>
                  )}
                </div>
              </div>
              {refusing === v.id && (
                <div className="flex flex-wrap items-end gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
                  <div className="min-w-[200px] flex-1">
                    <Label htmlFor={`refuse-${v.id}`}>Reason for refusal</Label>
                    <Input
                      id={`refuse-${v.id}`}
                      maxLength={500}
                      placeholder="e.g. Photo ID does not match"
                      value={refuseNote}
                      onChange={(e) => setRefuseNote(e.target.value)}
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={!refuseNote.trim()}
                    loading={refuse.isPending}
                    onClick={() => refuse.mutate({ id: v.id, note: refuseNote.trim() })}
                  >
                    Confirm refusal
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setRefusing(null)}>
                    Cancel
                  </Button>
                </div>
              )}
            </Card>
          ))}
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
