import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Search } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type {
  LibraryBook,
  LibraryIssue,
  LibraryReservation,
  ListResponse,
  ReadingSeat,
  SeatBooking,
} from "@/lib/types";
import { formatEnum, todayIst } from "@/lib/utils";
import { formatIstDate } from "@/lib/time";
import { formatInr } from "@/lib/format";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form-controls";

export function LibraryPage() {
  const [tab, setTab] = useState<"books" | "mine" | "seats">("books");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [seatDate, setSeatDate] = useState(todayIst());
  const [slotStart, setSlotStart] = useState<string | null>(null);
  const [cancelSeatBookingId, setCancelSeatBookingId] = useState<number | null>(null);
  const qc = useQueryClient();

  const booksQuery = useQuery({
    queryKey: ["library-books", q, page],
    queryFn: () =>
      api.get<ListResponse<LibraryBook>>("/library/books", { q, page, page_size: 20 }),
    enabled: tab === "books",
  });

  const seatsQuery = useQuery({
    queryKey: ["library-seats", seatDate],
    queryFn: () => api.get<ReadingSeat[]>("/library/seats", { date: seatDate }),
    enabled: tab === "seats",
  });

  const seatBookingsQuery = useQuery({
    queryKey: ["library-seat-bookings", seatDate],
    queryFn: () =>
      api.get<ListResponse<SeatBooking>>("/library/seat-bookings", {
        date: seatDate,
        page_size: 100,
      }),
    enabled: tab === "seats",
  });

  const issuesQuery = useQuery({
    queryKey: ["library-issues", "mine"],
    queryFn: () =>
      api.get<ListResponse<LibraryIssue>>("/library/issues", { active: true, page_size: 100 }),
    enabled: tab === "mine",
  });

  const reservationsQuery = useQuery({
    queryKey: ["library-reservations", "mine"],
    queryFn: () =>
      api.get<ListResponse<LibraryReservation>>("/library/reservations", { page_size: 100 }),
    enabled: tab === "mine",
  });

  const slotOptions = seatsQuery.data?.[0]?.slots.map((sl) => sl.slot_start) ?? [];
  const activeSlot = slotStart && slotOptions.includes(slotStart) ? slotStart : slotOptions[0];

  const reserve = useMutation({
    mutationFn: (bookId: number) => api.post("/library/reservations", { book_id: bookId }),
    onSuccess: () => {
      toast.success("Reserved! You'll be notified when it's back.");
      void qc.invalidateQueries({ queryKey: ["library-books"] });
      void qc.invalidateQueries({ queryKey: ["library-reservations"] });
    },
  });

  const renew = useMutation({
    mutationFn: (issueId: number) => api.post<LibraryIssue>(`/library/issues/${issueId}/renew`),
    onSuccess: () => {
      toast.success("Book renewed for 14 more days.");
      void qc.invalidateQueries({ queryKey: ["library-issues"] });
    },
  });

  const cancelSeat = useMutation({
    mutationFn: (bookingId: number) => api.delete(`/library/seat-bookings/${bookingId}`),
    onSuccess: () => {
      toast.success("Seat booking cancelled.");
      setCancelSeatBookingId(null);
      void qc.invalidateQueries({ queryKey: ["library-seats"] });
      void qc.invalidateQueries({ queryKey: ["library-seat-bookings"] });
    },
  });

  const bookSeat = useMutation({
    mutationFn: (p: { seatId: number; slotStart: string }) =>
      api.post<SeatBooking>("/library/seat-bookings", {
        seat_id: p.seatId,
        date: seatDate,
        slot_start: p.slotStart,
      }),
    onSuccess: () => {
      toast.success("Reading room seat booked.");
      void qc.invalidateQueries({ queryKey: ["library-seats"] });
      void qc.invalidateQueries({ queryKey: ["library-seat-bookings"] });
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Library & Reading Room"
        subtitle="Max 3 books · 14 days · 1 renewal · ₹2/day late fine. Reading room open 06:00–23:00."
      />

      <div className="flex gap-2">
        <Button variant={tab === "books" ? "default" : "outline"} onClick={() => setTab("books")}>
          <BookOpen className="h-4 w-4" />
          Search Books
        </Button>
        <Button variant={tab === "mine" ? "default" : "outline"} onClick={() => setTab("mine")}>
          My Books
        </Button>
        <Button variant={tab === "seats" ? "default" : "outline"} onClick={() => setTab("seats")}>
          Reading Room Seats
        </Button>
      </div>

      {tab === "books" && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-warm-muted" />
            <Input
              className="pl-9"
              placeholder="Search by title, author, ISBN or subject..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>
          {booksQuery.isLoading && <LoadingState />}
          {booksQuery.isError && <ErrorState onRetry={() => booksQuery.refetch()} />}
          {booksQuery.data && booksQuery.data.items.length === 0 && (
            <EmptyState title="No books found" />
          )}
          {booksQuery.data && booksQuery.data.items.length > 0 && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {booksQuery.data.items.map((book) => (
                  <Card key={book.id} className="flex flex-col justify-between p-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold">{book.title}</h3>
                        <Badge variant={book.available_copies > 0 ? "success" : "warning"}>
                          {book.available_copies}/{book.total_copies} avail
                        </Badge>
                      </div>
                      <p className="text-sm text-warm-muted">{book.author}</p>
                      <p className="mt-1 text-xs text-warm-muted">
                        {book.subject} · ISBN {book.isbn}
                      </p>
                    </div>
                    {book.available_copies === 0 && (
                      <Button
                        size="sm"
                        variant="teal"
                        className="mt-3"
                        loading={reserve.isPending}
                        onClick={() => reserve.mutate(book.id)}
                      >
                        Join reservation queue
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
              <Pagination
                page={booksQuery.data.page}
                pageSize={booksQuery.data.page_size}
                total={booksQuery.data.total}
                onPageChange={setPage}
              />
            </>
          )}
        </div>
      )}

      {tab === "mine" && (
        <div className="space-y-5">
          <div>
            <h2 className="mb-3 text-lg font-bold">Issued to me</h2>
            {issuesQuery.isLoading && <LoadingState />}
            {issuesQuery.isError && <ErrorState onRetry={() => issuesQuery.refetch()} />}
            {issuesQuery.data && issuesQuery.data.items.length === 0 && (
              <EmptyState title="No books issued right now" />
            )}
            {issuesQuery.data && issuesQuery.data.items.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {issuesQuery.data.items.map((iss) => (
                  <Card key={iss.id} className="flex flex-col justify-between p-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold">{iss.book.title}</h3>
                        {iss.overdue ? (
                          <Badge variant="danger">Overdue · {iss.days_late}d</Badge>
                        ) : (
                          <Badge variant="teal">Due {formatIstDate(iss.due_at)}</Badge>
                        )}
                      </div>
                      <p className="text-sm text-warm-muted">{iss.book.author}</p>
                      <p className="mt-1 text-xs text-warm-muted">
                        Issued {formatIstDate(iss.issued_at)} · Due {formatIstDate(iss.due_at)} ·
                        Renewals {iss.renewals}/1
                      </p>
                      {iss.fine > 0 && (
                        <p className="mt-1 text-xs font-semibold text-red-700">
                          Fine so far: {formatInr(iss.fine)}
                        </p>
                      )}
                    </div>
                    {iss.renewals < 1 && !iss.overdue && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-3"
                        loading={renew.isPending}
                        onClick={() => renew.mutate(iss.id)}
                      >
                        Renew
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>

          <div>
            <h2 className="mb-3 text-lg font-bold">My reservations</h2>
            {reservationsQuery.isLoading && <LoadingState />}
            {reservationsQuery.isError && (
              <ErrorState onRetry={() => reservationsQuery.refetch()} />
            )}
            {reservationsQuery.data && reservationsQuery.data.items.length === 0 && (
              <EmptyState title="No reservations" />
            )}
            {reservationsQuery.data && reservationsQuery.data.items.length > 0 && (
              <div className="space-y-2">
                {reservationsQuery.data.items.map((r) => (
                  <Card key={r.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="text-sm">
                      <p className="font-bold">{r.book.title}</p>
                      <p className="text-xs text-warm-muted">
                        Reserved {formatIstDate(r.created_at)}
                        {r.position != null ? ` · Queue position ${r.position}` : ""}
                      </p>
                    </div>
                    <Badge variant={statusVariant(r.status)}>{formatEnum(r.status)}</Badge>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "seats" && (
        <div className="space-y-4">
          <Input
            type="date"
            className="w-44"
            value={seatDate}
            onChange={(e) => setSeatDate(e.target.value)}
          />
          {seatsQuery.isLoading && <LoadingState />}
          {seatsQuery.isError && <ErrorState onRetry={() => seatsQuery.refetch()} />}
          {seatsQuery.data && seatsQuery.data.length === 0 && (
            <EmptyState title="No reading room seats listed for this date" />
          )}
          {seatsQuery.data && seatsQuery.data.length > 0 && activeSlot && (
            <>
              <div className="flex flex-wrap gap-2">
                {slotOptions.map((st) => (
                  <Button
                    key={st}
                    size="sm"
                    variant={st === activeSlot ? "default" : "outline"}
                    onClick={() => setSlotStart(st)}
                  >
                    {st}
                  </Button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {seatsQuery.data.map((seat) => {
                  const sl = seat.slots.find((x) => x.slot_start === activeSlot);
                  if (!sl) return null;
                  const myBooking = sl.mine
                    ? seatBookingsQuery.data?.items.find(
                        (b) => b.seat_id === seat.id && !b.cancelled && b.start_at === sl.start_at,
                      )
                    : undefined;
                  return (
                    <Card key={seat.id} className="p-3 text-center">
                      <p className="font-bold text-plum">Seat {seat.label}</p>
                      <p className="text-xs text-warm-muted">
                        {sl.slot_start} – {sl.end_at.slice(11, 16)}
                      </p>
                      <div className="mt-2">
                        {sl.mine ? (
                          <div className="space-y-1.5">
                            <Badge variant="teal">Your Seat</Badge>
                            {myBooking && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="w-full"
                                onClick={() => setCancelSeatBookingId(myBooking.id)}
                              >
                                Cancel
                              </Button>
                            )}
                          </div>
                        ) : sl.booked ? (
                          <Badge variant="muted">Booked</Badge>
                        ) : (
                          <Button
                            size="sm"
                            className="w-full"
                            loading={bookSeat.isPending}
                            onClick={() =>
                              bookSeat.mutate({ seatId: seat.id, slotStart: sl.slot_start })
                            }
                          >
                            Book
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelSeatBookingId)}
        title="Cancel seat booking?"
        description="The seat will be freed for another student."
        confirmLabel="Cancel booking"
        loading={cancelSeat.isPending}
        onCancel={() => setCancelSeatBookingId(null)}
        onConfirm={() => cancelSeatBookingId && cancelSeat.mutate(cancelSeatBookingId)}
      />
    </div>
  );
}
