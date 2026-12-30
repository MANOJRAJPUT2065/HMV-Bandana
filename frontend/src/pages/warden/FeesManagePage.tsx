import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { FeeRecord, ListResponse, Student } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";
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

  const feesQuery = useQuery({
    queryKey: ["fees", "all"],
    queryFn: () => api.get<ListResponse<FeeRecord>>("/fees", { page: 1, page_size: 50 }),
  });

  const studentsQuery = useQuery({
    queryKey: ["students", "fees"],
    queryFn: () => api.get<ListResponse<Student>>("/students", { page: 1, page_size: 100 }),
  });

  const add = useMutation({
    mutationFn: () =>
      api.post("/fees", {
        student_id: studentId,
        semester,
        amount: Number(amount),
        due_date: dueDate,
        status,
      }),
    onSuccess: () => {
      toast.success("Fee entry saved.");
      void qc.invalidateQueries({ queryKey: ["fees"] });
    },
  });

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
                  {s.full_name} ({s.roll_no})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="f-sem">Semester</Label>
            <Input id="f-sem" value={semester} onChange={(e) => setSemester(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="f-amt">Amount (₹)</Label>
            <Input id="f-amt" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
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
              disabled={!studentId || !dueDate || !Number(amount)}
              loading={add.isPending}
              onClick={() => add.mutate()}
            >
              Save Fee Record
            </Button>
          </div>
        </CardContent>
      </Card>

      {feesQuery.isLoading && <LoadingState />}
      {feesQuery.isError && <ErrorState onRetry={() => feesQuery.refetch()} />}
      {feesQuery.data && feesQuery.data.items.length === 0 && <EmptyState title="No fee records" />}
      {feesQuery.data && feesQuery.data.items.length > 0 && (
        <div className="space-y-2">
          {feesQuery.data.items.map((f) => (
            <Card key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <div>
                <p className="font-bold">{f.student_name || f.roll_no}</p>
                <p className="text-xs text-warm-muted">
                  {f.semester} · Due {formatDate(f.due_date)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-extrabold text-plum">{formatCurrency(f.amount)}</span>
                <Badge variant={statusVariant(f.status)}>{f.status}</Badge>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
