import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { FeeRecord, FeeStatus, ListResponse, Student } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-controls";

export function FeesManagePage() {
  const qc = useQueryClient();
  const [studentId, setStudentId] = useState("");
  const [semester, setSemester] = useState("Sem 2 (2026-27)");
  const [amount, setAmount] = useState("35000");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<"PENDING" | "PAID">("PENDING");

  const [filter, setFilter] = useState<"" | FeeStatus>("");
  const [page, setPage] = useState(1);

  const feesQuery = useQuery({
    queryKey: ["fees", "all", filter, page],
    queryFn: () =>
      api.get<ListResponse<FeeRecord>>("/fees", {
        status: filter || undefined,
        page,
        page_size: 50,
      }),
  });

  const studentsQuery = useQuery({
    queryKey: ["students", "fees"],
    queryFn: () => api.get<ListResponse<Student>>("/students", { page: 1, page_size: 100 }),
  });

  const add = useMutation({
    mutationFn: () =>
      api.post("/fees", {
        student_id: Number(studentId),
        semester: semester.trim(),
        amount: Math.round(Number(amount)),
        due_date: dueDate,
        status,
      }),
    onSuccess: () => {
      toast.success("Fee entry saved.");
      setStudentId("");
      void qc.invalidateQueries({ queryKey: ["fees"] });
    },
  });

  const setFeeStatus = useMutation({
    mutationFn: (p: { id: number; status: FeeStatus }) =>
      api.patch<FeeRecord>(`/fees/${p.id}`, { status: p.status }),
    onSuccess: (f) => {
      toast.success(f.status === "PAID" ? "Marked as paid." : "Marked as pending.");
      void qc.invalidateQueries({ queryKey: ["fees"] });
    },
  });

  const amountValid = Number.isInteger(Number(amount)) && Number(amount) > 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Hostel Fees" subtitle="Display-only semester fee records entered by wardens." />

      <Card>
        <CardHeader>
          <CardTitle>Add Fee Entry</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <Label htmlFor="f-student">Student</Label>
            <Select id="f-student" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
              <option value="">Choose...</option>
              {(studentsQuery.data?.items || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                  {s.roll_no ? ` (${s.roll_no})` : ""}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="f-sem">Semester</Label>
            <Input id="f-sem" maxLength={40} value={semester} onChange={(e) => setSemester(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="f-amt">Amount (₹)</Label>
            <Input
              id="f-amt"
              type="number"
              min={1}
              step={1}
              value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="f-due">Due date</Label>
            <Input id="f-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="f-st">Status</Label>
            <Select
              id="f-st"
              value={status}
              onChange={(e) => setStatus(e.target.value as "PENDING" | "PAID")}
            >
              <option value="PENDING">PENDING</option>
              <option value="PAID">PAID</option>
            </Select>
          </div>
          <div className="sm:col-span-2 lg:col-span-5">
            <Button
              disabled={!studentId || !dueDate || !amountValid || semester.trim().length < 2}
              loading={add.isPending}
              onClick={() => add.mutate()}
            >
              Save Fee Record
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Select
          className="w-40"
          aria-label="Filter by status"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value as "" | FeeStatus);
            setPage(1);
          }}
        >
          <option value="">All</option>
          <option value="PENDING">Pending</option>
          <option value="PAID">Paid</option>
        </Select>
      </div>

      {feesQuery.isLoading && <LoadingState />}
      {feesQuery.isError && <ErrorState onRetry={() => feesQuery.refetch()} />}
      {feesQuery.data && feesQuery.data.items.length === 0 && <EmptyState title="No fee records" />}
      {feesQuery.data && feesQuery.data.items.length > 0 && (
        <div className="space-y-2">
          {feesQuery.data.items.map((f) => (
            <Card key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <div>
                <p className="font-bold">
                  {f.student.full_name}
                  {f.student.roll_no && (
                    <span className="ml-1 font-normal text-warm-muted">({f.student.roll_no})</span>
                  )}
                </p>
                <p className="text-xs text-warm-muted">
                  {f.semester} · Due {formatDate(f.due_date)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-extrabold text-plum">{formatCurrency(f.amount)}</span>
                <Badge variant={statusVariant(f.status)}>{f.status}</Badge>
                {f.overdue && f.status === "PENDING" && <Badge variant="danger">Overdue</Badge>}
                <Button
                  size="sm"
                  variant={f.status === "PAID" ? "outline" : "teal"}
                  loading={setFeeStatus.isPending && setFeeStatus.variables?.id === f.id}
                  onClick={() =>
                    setFeeStatus.mutate({
                      id: f.id,
                      status: f.status === "PAID" ? "PENDING" : "PAID",
                    })
                  }
                >
                  {f.status === "PAID" ? "Mark pending" : "Mark paid"}
                </Button>
              </div>
            </Card>
          ))}
          <Pagination
            page={feesQuery.data.page}
            pageSize={feesQuery.data.page_size}
            total={feesQuery.data.total}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
