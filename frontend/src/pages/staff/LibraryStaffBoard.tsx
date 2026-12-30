import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { LibraryBook, ListResponse, Student } from "@/lib/types";
import { PageHeader } from "@/components/StateViews";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-controls";

export function LibraryStaffBoard() {
  const qc = useQueryClient();
  const [bookId, setBookId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [issueId, setIssueId] = useState("");

  const booksQuery = useQuery({
    queryKey: ["library-books", "staff"],
    queryFn: () => api.get<ListResponse<LibraryBook>>("/library/books", { page: 1, page_size: 100 }),
  });

  const studentsQuery = useQuery({
    queryKey: ["students", "library"],
    queryFn: () => api.get<ListResponse<Student>>("/students", { page: 1, page_size: 100 }),
  });

  const issue = useMutation({
    mutationFn: () => api.post("/library/issues", { book_id: bookId, student_id: studentId }),
    onSuccess: () => {
      toast.success("Book issued (14-day return window).");
      void qc.invalidateQueries({ queryKey: ["library-books"] });
    },
  });

  const ret = useMutation({
    mutationFn: () => api.post(`/library/issues/${issueId.trim()}/return`),
    onSuccess: () => {
      toast.success("Book returned (fine calculated if overdue).");
      setIssueId("");
      void qc.invalidateQueries({ queryKey: ["library-books"] });
    },
  });

  const renew = useMutation({
    mutationFn: () => api.post(`/library/issues/${issueId.trim()}/renew`),
    onSuccess: () => {
      toast.success("Book renewed.");
      setIssueId("");
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Library Desk"
        subtitle="Issue, return, and renew books (max 3 per student, 14 days, 1 renewal, ₹2/day fine)."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Issue a Book</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label htmlFor="l-book">Book</Label>
              <Select id="l-book" value={bookId} onChange={(e) => setBookId(e.target.value)}>
                <option value="">Choose a book...</option>
                {(booksQuery.data?.items || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.available_copies} avail)
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="l-student">Student</Label>
              <Select id="l-student" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                <option value="">Choose a student...</option>
                {(studentsQuery.data?.items || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.roll_no})
                  </option>
                ))}
              </Select>
            </div>
            <Button
              disabled={!bookId || !studentId}
              loading={issue.isPending}
              onClick={() => issue.mutate()}
            >
              Issue Book
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Return or Renew by Issue ID</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label htmlFor="l-issue">Issue ID</Label>
              <Input
                id="l-issue"
                placeholder="Paste issue ID..."
                value={issueId}
                onChange={(e) => setIssueId(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button
                variant="teal"
                disabled={!issueId.trim()}
                loading={ret.isPending}
                onClick={() => ret.mutate()}
              >
                Mark Returned
              </Button>
              <Button
                variant="outline"
                disabled={!issueId.trim()}
                loading={renew.isPending}
                onClick={() => renew.mutate()}
              >
                Renew (1 max)
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
