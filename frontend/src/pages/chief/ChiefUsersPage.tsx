import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { Hostel, ListResponse, Student } from "@/lib/types";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-controls";

export function ChiefUsersPage() {
  const qc = useQueryClient();
  const [hostelFilter, setHostelFilter] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [course, setCourse] = useState("BCA");
  const [year, setYear] = useState("1");
  const [hostelId, setHostelId] = useState("");

  const hostelsQuery = useQuery({
    queryKey: ["hostels"],
    queryFn: async () => {
      const res = await api.get<Hostel[] | ListResponse<Hostel>>("/hostels");
      return Array.isArray(res) ? res : res.items || [];
    },
  });

  const studentsQuery = useQuery({
    queryKey: ["students", "chief", hostelFilter],
    queryFn: () =>
      api.get<ListResponse<Student>>("/students", {
        hostel_id: hostelFilter || undefined,
        page: 1,
        page_size: 50,
      }),
  });

  const createStudent = useMutation({
    mutationFn: () =>
      api.post("/students", {
        full_name: fullName.trim(),
        email: email.trim(),
        roll_no: rollNo.trim(),
        course: course.trim(),
        year: Number(year),
        hostel_id: hostelId || hostelsQuery.data?.[0]?.id,
      }),
    onSuccess: () => {
      toast.success("Student account created (password change required on first login).");
      setFullName("");
      setEmail("");
      setRollNo("");
      void qc.invalidateQueries({ queryKey: ["students"] });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Residents"
        subtitle="Manage student records across Kirti, Pragati & Ojasvi hostels."
        action={
          <Select
            className="w-44"
            value={hostelFilter}
            onChange={(e) => setHostelFilter(e.target.value)}
          >
            <option value="">All hostels</option>
            {(hostelsQuery.data || []).map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </Select>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Add Student Account</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Label htmlFor="u-name">Full name</Label>
            <Input id="u-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="u-email">Email</Label>
            <Input id="u-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="u-roll">Roll No</Label>
            <Input id="u-roll" value={rollNo} onChange={(e) => setRollNo(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="u-course">Course</Label>
            <Input id="u-course" value={course} onChange={(e) => setCourse(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="u-year">Year</Label>
            <Input id="u-year" type="number" min={1} max={5} value={year} onChange={(e) => setYear(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="u-hostel">Hostel</Label>
            <Select id="u-hostel" value={hostelId} onChange={(e) => setHostelId(e.target.value)}>
              {(hostelsQuery.data || []).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <Button
              disabled={!fullName.trim() || !email.trim() || !rollNo.trim()}
              loading={createStudent.isPending}
              onClick={() => createStudent.mutate()}
            >
              Create Student
            </Button>
          </div>
        </CardContent>
      </Card>

      {studentsQuery.isLoading && <LoadingState />}
      {studentsQuery.isError && <ErrorState onRetry={() => studentsQuery.refetch()} />}
      {studentsQuery.data && studentsQuery.data.items.length === 0 && (
        <EmptyState title="No students found" />
      )}
      {studentsQuery.data && studentsQuery.data.items.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {studentsQuery.data.items.map((s) => (
            <Card key={s.id} className="p-4 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold">{s.full_name}</p>
                  <p className="text-xs text-warm-muted">{s.email}</p>
                  <p className="mt-1 text-xs">
                    {s.roll_no} · {s.course} Yr {s.year}
                  </p>
                </div>
                {s.hostel_name && <Badge variant="plum">{s.hostel_name}</Badge>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
