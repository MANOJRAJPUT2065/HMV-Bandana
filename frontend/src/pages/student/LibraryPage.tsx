import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Search } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { LibraryBook, ListResponse, ReadingSeat } from "@/lib/types";
import { todayIst } from "@/lib/utils";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form-controls";

export function LibraryPage() {
  const [tab, setTab] = useState<"books" | "seats">("books");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [seatDate, setSeatDate] = useState(todayIst());
  const qc = useQueryClient();

  const booksQuery = useQuery({
    queryKey: ["library-books", q, page],
    queryFn: () =>
      api.get<ListResponse<LibraryBook>>("/library/books", { q, page, page_size: 20 }),
    enabled: tab === "books",
  });

  const seatsQuery = useQuery({
    queryKey: ["library-seats", seatDate],
    queryFn: async () => {
      const res = await api.get<ReadingSeat[] | ListResponse<ReadingSeat>>(
        "/library/seats",
        { date: seatDate },
      );
      return Array.isArray(res) ? res : res.items || [];
    },
    enabled: tab === "seats",
  });

  const reserve = useMutation({
    mutationFn: (bookId: string) => api.post("/library/reservations", { book_id: bookId }),
    onSuccess: () => {
      toast.success("Reserved! You'll be notified when it's back.");
      void qc.invalidateQueries({ queryKey: ["library-books"] });
    },
  });

  const bookSeat = useMutation({
    mutationFn: (seat: ReadingSeat) =>
      api.post("/library/seat-bookings", {
        seat_id: seat.id,
        date: seat.date,
        slot_label: seat.slot_label,
      }),
    onSuccess: () => {
      toast.success("Reading room seat booked.");
      void qc.invalidateQueries({ queryKey: ["library-seats"] });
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
          {seatsQuery.data && seatsQuery.data.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {seatsQuery.data.map((s) => (
                <Card key={`${s.id}-${s.slot_label}`} className="p-3 text-center">
                  <p className="font-bold text-plum">Seat {s.seat_number}</p>
                  <p className="text-xs text-warm-muted">{s.slot_label}</p>
                  <div className="mt-2">
                    {s.booked_by_me ? (
                      <Badge variant="teal">Your Seat</Badge>
                    ) : s.booked ? (
                      <Badge variant="muted">Booked</Badge>
                    ) : (
                      <Button
                        size="sm"
                        className="w-full"
                        loading={bookSeat.isPending}
                        onClick={() => bookSeat.mutate(s)}
                      >
                        Book
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
