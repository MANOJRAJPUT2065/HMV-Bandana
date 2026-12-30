import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type {
  Id,
  LibraryBook,
  LibraryIssue,
  LibraryReservation,
  ListResponse,
  UserBrief,
} from "@/lib/types";
import { formatIstDate } from "@/lib/time";
import { formatInr } from "@/lib/format";
import { formatEnum } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-controls";

export function LibraryStaffBoard() {
  const qc = useQueryClient();
  const [bookSearch, setBookSearch] = useState("");
  const [bookId, setBookId] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [student, setStudent] = useState<UserBrief | null>(null);
  const [issueId, setIssueId] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [newBook, setNewBook] = useState({
    title: "",
    author: "",
    isbn: "",
    subject: "",
    total_copies: "1",
  });

  const booksQuery = useQuery({
    queryKey: ["library-books", "staff", bookSearch],
    queryFn: () =>
      api.get<ListResponse<LibraryBook>>("/library/books", {
        q: bookSearch.trim() || undefined,
        page: 1,
        page_size: 100,
      }),
  });

  const issuesQuery = useQuery({
    queryKey: ["library-issues", "staff", overdueOnly],
    queryFn: () =>
      api.get<ListResponse<LibraryIssue>>("/library/issues", {
        active: true,
        overdue: overdueOnly ? true : undefined,
        page: 1,
        page_size: 100,
      }),
  });

  const reservationsQuery = useQuery({
    queryKey: ["library-reservations", "staff"],
    queryFn: () =>
      api.get<ListResponse<LibraryReservation>>("/library/reservations", {
        page: 1,
        page_size: 50,
      }),
  });

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ["library-books"] });
    void qc.invalidateQueries({ queryKey: ["library-issues"] });
    void qc.invalidateQueries({ queryKey: ["library-reservations"] });
  };

  const lookup = useMutation({
    mutationFn: () =>
      api.get<UserBrief>("/students/lookup", { roll_no: rollNo.trim() }),
    onSuccess: (s) => setStudent(s),
    onError: () => setStudent(null),
  });

  const issue = useMutation({
    mutationFn: () =>
      api.post<LibraryIssue>("/library/issues", {
        book_id: Number(bookId),
        student_id: student!.id,
      }),
    onSuccess: (iss) => {
      toast.success(`Book issued — due ${formatIstDate(iss.due_at)}.`);
      setBookId("");
      invalidateAll();
    },
  });

  const ret = useMutation({
    mutationFn: (id: Id) => api.post<LibraryIssue>(`/library/issues/${id}/return`),
    onSuccess: (iss) => {
      toast.success(
        iss.fine > 0 ? `Book returned. Fine: ${formatInr(iss.fine)}.` : "Book returned.",
      );
      setIssueId("");
      invalidateAll();
    },
  });

  const renew = useMutation({
    mutationFn: (id: Id) => api.post<LibraryIssue>(`/library/issues/${id}/renew`),
    onSuccess: (iss) => {
      toast.success(`Book renewed — new due date ${formatIstDate(iss.due_at)}.`);
      setIssueId("");
      invalidateAll();
    },
  });

  const addBook = useMutation({
    mutationFn: () =>
      api.post<LibraryBook>("/library/books", {
        title: newBook.title.trim(),
        author: newBook.author.trim(),
        isbn: newBook.isbn.trim(),
        subject: newBook.subject.trim(),
        total_copies: Number(newBook.total_copies) || 1,
      }),
    onSuccess: () => {
      toast.success("Book added to catalogue.");
      setNewBook({ title: "", author: "", isbn: "", subject: "", total_copies: "1" });
      invalidateAll();
    },
  });

  const issueIdNum = Number(issueId.trim());
  const issueIdValid = Number.isInteger(issueIdNum) && issueIdNum > 0;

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
              <Label htmlFor="l-search">Search books</Label>
              <Input
                id="l-search"
                placeholder="Title, author or ISBN..."
                value={bookSearch}
                onChange={(e) => setBookSearch(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="l-book">Book</Label>
              <Select id="l-book" value={bookId} onChange={(e) => setBookId(e.target.value)}>
                <option value="">Choose a book...</option>
                {(booksQuery.data?.items || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.available_copies} avail{b.waiting ? `, ${b.waiting} waiting` : ""})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="l-roll">Student roll number</Label>
              <div className="flex gap-2">
                <Input
                  id="l-roll"
                  placeholder="e.g. HMV24005"
                  value={rollNo}
                  onChange={(e) => {
                    setRollNo(e.target.value);
                    setStudent(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && rollNo.trim().length >= 2) lookup.mutate();
                  }}
                />
                <Button
                  variant="outline"
                  disabled={rollNo.trim().length < 2}
                  loading={lookup.isPending}
                  onClick={() => lookup.mutate()}
                >
                  Find
                </Button>
              </div>
              {student && (
                <p className="mt-1.5 text-xs text-teal-hover">
                  {student.full_name} ({student.roll_no})
                  {student.hostel_name ? ` · ${student.hostel_name}` : ""}
                </p>
              )}
            </div>
            <Button
              disabled={!bookId || !student}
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
                inputMode="numeric"
                placeholder="Issue number..."
                value={issueId}
                onChange={(e) => setIssueId(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button
                variant="teal"
                disabled={!issueIdValid}
                loading={ret.isPending}
                onClick={() => ret.mutate(issueIdNum)}
              >
                Mark Returned
              </Button>
              <Button
                variant="outline"
                disabled={!issueIdValid}
                loading={renew.isPending}
                onClick={() => renew.mutate(issueIdNum)}
              >
                Renew (1 max)
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Books Currently Issued</CardTitle>
            <label className="flex items-center gap-2 text-xs text-warm-muted">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => setOverdueOnly(e.target.checked)}
              />
              Overdue only
            </label>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {issuesQuery.isLoading && <LoadingState />}
          {issuesQuery.isError && <ErrorState onRetry={() => issuesQuery.refetch()} />}
          {issuesQuery.data && issuesQuery.data.items.length === 0 && (
            <EmptyState title={overdueOnly ? "No overdue books" : "No books currently issued"} />
          )}
          {(issuesQuery.data?.items || []).map((iss) => (
            <div
              key={iss.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warm-border p-3 text-sm"
            >
              <div>
                <p className="font-bold">
                  #{iss.id} · {iss.book.title}
                </p>
                <p className="text-xs text-warm-muted">
                  {iss.student.full_name}
                  {iss.student.roll_no ? ` (${iss.student.roll_no})` : ""} · Due{" "}
                  {formatIstDate(iss.due_at)} · Renewals {iss.renewals}/1
                </p>
                {iss.overdue && (
                  <p className="mt-0.5 text-xs font-semibold text-red-700">
                    {iss.days_late} day{iss.days_late === 1 ? "" : "s"} late · Fine{" "}
                    {formatInr(iss.fine)}
                  </p>
                )}
              </div>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="teal"
                  disabled={ret.isPending}
                  onClick={() => ret.mutate(iss.id)}
                >
                  Return
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={renew.isPending || iss.renewals >= 1 || iss.overdue}
                  onClick={() => renew.mutate(iss.id)}
                >
                  Renew
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Add a Book</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["title", "Title"],
                ["author", "Author"],
                ["isbn", "ISBN"],
                ["subject", "Subject"],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <Label htmlFor={`nb-${key}`}>{label}</Label>
                <Input
                  id={`nb-${key}`}
                  value={newBook[key]}
                  onChange={(e) => setNewBook((b) => ({ ...b, [key]: e.target.value }))}
                />
              </div>
            ))}
            <div>
              <Label htmlFor="nb-copies">Copies</Label>
              <Input
                id="nb-copies"
                type="number"
                min={1}
                value={newBook.total_copies}
                onChange={(e) => setNewBook((b) => ({ ...b, total_copies: e.target.value }))}
              />
            </div>
            <div className="flex items-end">
              <Button
                className="w-full"
                disabled={
                  !newBook.title.trim() ||
                  !newBook.author.trim() ||
                  !newBook.isbn.trim() ||
                  !newBook.subject.trim()
                }
                loading={addBook.isPending}
                onClick={() => addBook.mutate()}
              >
                Add Book
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Reservations Queue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {reservationsQuery.isError && (
              <ErrorState onRetry={() => reservationsQuery.refetch()} />
            )}
            {reservationsQuery.data && reservationsQuery.data.items.length === 0 && (
              <p className="py-4 text-center text-xs text-warm-muted">No reservations</p>
            )}
            {(reservationsQuery.data?.items || []).map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl border border-warm-border p-2.5 text-sm"
              >
                <div>
                  <p className="font-bold">{r.book.title}</p>
                  <p className="text-xs text-warm-muted">
                    {r.student.full_name}
                    {r.student.roll_no ? ` (${r.student.roll_no})` : ""}
                    {r.position ? ` · #${r.position} in queue` : ""}
                  </p>
                </div>
                <Badge variant={statusVariant(r.status)}>{formatEnum(r.status)}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
