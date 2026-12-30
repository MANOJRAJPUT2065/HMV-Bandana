import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import type { ListResponse, Student } from "@/lib/types";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form-controls";

export function StudentsPage() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ["students", q, page],
    queryFn: () =>
      api.get<ListResponse<Student>>("/students", { q: q || undefined, page, page_size: 20 }),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Students"
        subtitle="Resident directory (scoped to your hostel for wardens)."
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
                    </td>
                    <td className="px-4 py-3 font-medium">{s.roll_no}</td>
                    <td className="px-4 py-3">
                      {s.course} · Yr {s.year}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {s.hostel_name && <Badge variant="plum">{s.hostel_name}</Badge>}
                        {s.room_number ? (
                          <Badge variant="teal">Room {s.room_number}</Badge>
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
    </div>
  );
}
