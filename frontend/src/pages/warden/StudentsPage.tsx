import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Search, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import type { GuardianInput, ListResponse, Student } from "@/lib/types";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/form-controls";

const PHONE_RE = /^\+?[0-9 -]{10,15}$/;
const phoneMsg = "10–15 digits, may start with +";

// Mirrors backend StudentCreate / GuardianIn.
const schema = z
  .object({
    email: z.string().trim().regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, "Enter a valid email"),
    roll_no: z.string().trim().min(2, "At least 2 characters").max(30),
    full_name: z.string().trim().min(2, "At least 2 characters").max(120),
    course: z.string().trim(),
    year: z.coerce.number().int().min(1).max(6),
    phone: z.string().trim(),
    blood_group: z.string().trim(),
    home_address: z.string().trim(),
    medical_notes: z.string().trim(),
    g_name: z.string().trim(),
    g_relation: z.string().trim(),
    g_phone: z.string().trim(),
  })
  .superRefine((d, ctx) => {
    const anyGuardian = d.g_name || d.g_relation || d.g_phone;
    if (!anyGuardian) return;
    if (d.g_name.length < 2) ctx.addIssue({ code: "custom", path: ["g_name"], message: "At least 2 characters" });
    if (d.g_relation.length < 2)
      ctx.addIssue({ code: "custom", path: ["g_relation"], message: "At least 2 characters" });
    if (!PHONE_RE.test(d.g_phone)) ctx.addIssue({ code: "custom", path: ["g_phone"], message: phoneMsg });
  });

type FormValues = z.infer<typeof schema>;

const EMPTY: FormValues = {
  email: "",
  roll_no: "",
  full_name: "",
  course: "",
  year: 1,
  phone: "",
  blood_group: "",
  home_address: "",
  medical_notes: "",
  g_name: "",
  g_relation: "",
  g_phone: "",
};

function AddStudentDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [created, setCreated] = useState<Student | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY });

  const create = useMutation({
    mutationFn: (v: FormValues) => {
      const guardians: GuardianInput[] = v.g_name
        ? [{ name: v.g_name, relation: v.g_relation, phone: v.g_phone }]
        : [];
      return api.post<Student>("/students", {
        email: v.email,
        roll_no: v.roll_no,
        full_name: v.full_name,
        course: v.course,
        year: v.year,
        phone: v.phone,
        blood_group: v.blood_group,
        home_address: v.home_address,
        medical_notes: v.medical_notes,
        guardians,
      });
    },
    onSuccess: (s) => {
      toast.success("Student account created.");
      setCreated(s);
      void qc.invalidateQueries({ queryKey: ["students"] });
      void qc.invalidateQueries({ queryKey: ["students-for-allot"] });
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        for (const [field, message] of Object.entries(err.fields)) {
          if (field in EMPTY) setError(field as keyof FormValues, { message });
        }
        if (err.code === "EMAIL_EXISTS") setError("email", { message: err.message });
        if (err.code === "ROLL_NO_EXISTS") setError("roll_no", { message: err.message });
      }
    },
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <Card className="my-8 w-full max-w-lg p-6">
        {created ? (
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-plum">Student created</h3>
            <p className="text-sm">
              {created.full_name} ({created.roll_no}) can now sign in with {created.email}.
            </p>
            {created.temporary_password && (
              <div className="rounded-xl border border-teal-border bg-teal-soft/50 p-3">
                <p className="text-xs font-semibold text-warm-muted">
                  Temporary password — shown only once. Share it with the student; she must change it
                  at first sign-in.
                </p>
                <p className="mt-1 select-all font-mono text-lg font-bold">
                  {created.temporary_password}
                </p>
              </div>
            )}
            <div className="flex justify-end">
              <Button onClick={onClose}>Done</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit((v) => create.mutate(v))} className="space-y-3" noValidate>
            <h3 className="text-lg font-bold text-plum">Add Student</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="s-name">Full name</Label>
                <Input id="s-name" {...register("full_name")} />
                <FieldError message={errors.full_name?.message} />
              </div>
              <div>
                <Label htmlFor="s-email">Email</Label>
                <Input id="s-email" type="email" {...register("email")} />
                <FieldError message={errors.email?.message} />
              </div>
              <div>
                <Label htmlFor="s-roll">Roll number</Label>
                <Input id="s-roll" {...register("roll_no")} />
                <FieldError message={errors.roll_no?.message} />
              </div>
              <div>
                <Label htmlFor="s-course">Course</Label>
                <Input id="s-course" {...register("course")} />
              </div>
              <div>
                <Label htmlFor="s-year">Year</Label>
                <Select id="s-year" {...register("year")}>
                  {[1, 2, 3, 4, 5, 6].map((y) => (
                    <option key={y} value={y}>
                      Year {y}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="s-phone">Phone</Label>
                <Input id="s-phone" {...register("phone")} />
              </div>
              <div>
                <Label htmlFor="s-blood">Blood group</Label>
                <Input id="s-blood" {...register("blood_group")} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="s-addr">Home address</Label>
                <Textarea id="s-addr" rows={2} {...register("home_address")} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="s-med">Medical notes (optional)</Label>
                <Textarea id="s-med" rows={2} {...register("medical_notes")} />
              </div>
            </div>
            <p className="pt-1 text-sm font-semibold">Guardian (optional)</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="g-name">Name</Label>
                <Input id="g-name" {...register("g_name")} />
                <FieldError message={errors.g_name?.message} />
              </div>
              <div>
                <Label htmlFor="g-rel">Relation</Label>
                <Input id="g-rel" placeholder="Mother" {...register("g_relation")} />
                <FieldError message={errors.g_relation?.message} />
              </div>
              <div>
                <Label htmlFor="g-phone">Phone</Label>
                <Input id="g-phone" {...register("g_phone")} />
                <FieldError message={errors.g_phone?.message} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={onClose} disabled={create.isPending}>
                Cancel
              </Button>
              <Button type="submit" loading={create.isPending}>
                Create student
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}

export function StudentsPage() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);

  const query = useQuery({
    queryKey: ["students", q, page],
    queryFn: () =>
      api.get<ListResponse<Student>>("/students", {
        q: q.trim() || undefined,
        page,
        page_size: 20,
      }),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Students"
        subtitle="Resident directory (scoped to your hostel for wardens)."
        action={
          <Button onClick={() => setAdding(true)}>
            <UserPlus className="h-4 w-4" />
            Add student
          </Button>
        }
      />
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-warm-muted" />
        <Input
          className="pl-9"
          placeholder="Search name, roll number, or email..."
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data && query.data.items.length === 0 && <EmptyState title="No students found" />}
      {query.data && query.data.items.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-2xl border border-warm-border bg-white shadow-sm">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-warm-border bg-warm-subtle text-xs uppercase text-warm-muted">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Hostel / Room</th>
                  <th className="px-4 py-3">Phone</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((s) => (
                  <tr key={s.id} className="border-b border-warm-border/60 last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-bold">{s.full_name}</p>
                      <p className="text-xs text-warm-muted">{s.email}</p>
                      {!s.is_active && <Badge variant="muted">Inactive</Badge>}
                    </td>
                    <td className="px-4 py-3 font-medium">{s.roll_no || "—"}</td>
                    <td className="px-4 py-3">
                      {s.course || "—"}
                      {s.year ? ` · Yr ${s.year}` : ""}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {s.hostel_name && <Badge variant="plum">{s.hostel_name}</Badge>}
                        {s.room ? (
                          <Badge variant="teal">
                            Room {s.room.room_number} · Bed {s.room.bed_label}
                          </Badge>
                        ) : (
                          <Badge variant="muted">Unallotted</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-warm-muted">{s.phone || "—"}</td>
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
        </>
      )}

      {adding && <AddStudentDialog onClose={() => setAdding(false)} />}
    </div>
  );
}
