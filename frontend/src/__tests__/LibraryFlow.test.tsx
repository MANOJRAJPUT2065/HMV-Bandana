import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LibraryPage } from "@/pages/student/LibraryPage";
import { LibraryStaffBoard } from "@/pages/staff/LibraryStaffBoard";
import { renderWithQuery } from "@/test/renderWithQuery";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Library flows (OpenAPI shapes)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lets a student reserve an unavailable book and renew an active issue", async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const s = String(url);
      if (s.includes("/library/books") && (!init?.method || init.method === "GET")) {
        return json({
          items: [
            {
              id: 1,
              title: "Clean Architecture",
              author: "Robert Martin",
              isbn: "9780134494166",
              subject: "CS",
              total_copies: 1,
              available_copies: 0,
              waiting: 0,
            },
          ],
          total: 1,
          page: 1,
          page_size: 20,
        });
      }
      if (s.endsWith("/library/reservations") && init?.method === "POST") {
        return json({ id: 9, book: { id: 1, title: "Clean Architecture" }, status: "WAITING" }, 201);
      }
      if (s.includes("/library/issues") && (!init?.method || init.method === "GET")) {
        return json({
          items: [
            {
              id: 15,
              book: { id: 2, title: "Wings of Fire", author: "APJ Abdul Kalam" },
              student: { id: 10, full_name: "Ananya", roll_no: "HMV24001" },
              issued_at: "2026-12-20T05:00:00Z",
              due_at: "2027-01-03T05:00:00Z",
              returned_at: null,
              renewals: 0,
              overdue: false,
              days_late: 0,
              fine: 0,
            },
          ],
          total: 1,
          page: 1,
          page_size: 100,
        });
      }
      if (s.includes("/library/reservations")) {
        return json({ items: [], total: 0, page: 1, page_size: 100 });
      }
      if (s.endsWith("/library/issues/15/renew") && init?.method === "POST") {
        return json({ id: 15, renewals: 1, due_at: "2027-01-17T05:00:00Z", fine: 0 });
      }
      return json({});
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQuery(<LibraryPage />);
    expect(await screen.findByText("Clean Architecture")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /join reservation queue/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/library/reservations"),
        expect.objectContaining({ method: "POST" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /my books/i }));
    expect(await screen.findByText("Wings of Fire")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^renew$/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/library/issues/15/renew"),
        expect.objectContaining({ method: "POST" }),
      );
    });
  });

  it("lets library staff look up a student, issue a book, and return with fine", async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const s = String(url);
      if (s.includes("/library/books")) {
        return json({
          items: [
            { id: 3, title: "Python Basics", author: "A. Dev", isbn: "123", subject: "CS", total_copies: 2, available_copies: 2 },
          ],
          total: 1,
          page: 1,
          page_size: 100,
        });
      }
      if (s.includes("/students/lookup")) {
        return json({ id: 11, full_name: "Simran Kaur", roll_no: "HMV24005", hostel_name: "Kirti" });
      }
      if (s.endsWith("/library/issues") && init?.method === "POST") {
        return json({ id: 22, due_at: "2027-01-13T05:00:00Z" }, 201);
      }
      if (s.includes("/library/issues") && (!init?.method || init.method === "GET")) {
        return json({
          items: [
            {
              id: 21,
              book: { id: 4, title: "OS Concepts", author: "Silberschatz" },
              student: { id: 11, full_name: "Simran Kaur", roll_no: "HMV24005" },
              issued_at: "2026-12-01T05:00:00Z",
              due_at: "2026-12-15T05:00:00Z",
              renewals: 0,
              overdue: true,
              days_late: 5,
              fine: 10,
            },
          ],
          total: 1,
          page: 1,
          page_size: 100,
        });
      }
      if (s.includes("/library/reservations")) {
        return json({ items: [], total: 0, page: 1, page_size: 50 });
      }
      if (s.endsWith("/library/issues/21/return")) {
        return json({ id: 21, fine: 10 });
      }
      return json({});
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQuery(<LibraryStaffBoard />);
    expect(await screen.findByText(/OS Concepts/)).toBeInTheDocument();
    expect(screen.getByText(/5 days late/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^book$/i), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText(/student roll number/i), { target: { value: "HMV24005" } });
    fireEvent.click(screen.getByRole("button", { name: /^find$/i }));
    expect(await screen.findByText(/Simran Kaur/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /issue book/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/library/issues"),
        expect.objectContaining({ method: "POST" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /^return$/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/library/issues/21/return"),
        expect.objectContaining({ method: "POST" }),
      );
    });
  });
});
