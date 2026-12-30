import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GymPage } from "@/pages/student/GymPage";
import { MessPage } from "@/pages/student/MessPage";
import { renderWithQuery } from "@/test/renderWithQuery";

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    user: { id: 10, full_name: "Ananya", role: "STUDENT", hostel_id: 1, hostel_name: "Kirti" },
  }),
}));

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Gym & Mess student flows", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("books an open gym slot and cancels an existing booking via confirmation", async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const s = String(url);
      if (s.includes("/gym/slots")) {
        return json([
          {
            id: 7,
            start_at: "2026-12-31T00:30:00Z",
            end_at: "2026-12-31T01:30:00Z",
            trainer_name: "Coach Meera",
            capacity: 15,
            booked: 4,
            available: 11,
            my_booking_id: null,
          },
          {
            id: 8,
            start_at: "2026-12-31T11:30:00Z",
            end_at: "2026-12-31T12:30:00Z",
            trainer_name: "Coach Meera",
            capacity: 15,
            booked: 15,
            available: 0,
            my_booking_id: 42,
          },
        ]);
      }
      if (s.endsWith("/gym/bookings") && init?.method === "POST") {
        return json({ id: 43 }, 201);
      }
      if (s.endsWith("/gym/bookings/42") && init?.method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      return json({});
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQuery(<GymPage />);
    expect(await screen.findByText(/06:00 – 07:00/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /book slot/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/gym/bookings"),
        expect.objectContaining({ method: "POST" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /booked · cancel/i }));
    fireEvent.click(screen.getByRole("button", { name: /^cancel booking$/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/gym/bookings/42"),
        expect.objectContaining({ method: "DELETE" }),
      );
    });
  });

  it("renders mess weekly menu, submits rating, and requests special diet", async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const s = String(url);
      if (s.includes("/mess/menu")) {
        return json({
          hostel_id: 1,
          week_start: "2026-12-28",
          days: [
            { day_of_week: 0, breakfast: "Poha", lunch: "Rajma Chawal", snacks: "Tea", dinner: "Dal Roti" },
          ],
        });
      }
      if (s.includes("/mess/diet-requests") && (!init?.method || init.method === "GET")) {
        return json({ items: [], total: 0, page: 1, page_size: 5 });
      }
      if (s.endsWith("/mess/feedback") && init?.method === "POST") {
        return json({ ok: true }, 201);
      }
      if (s.endsWith("/mess/diet-requests") && init?.method === "POST") {
        return json({ id: 5, diet_type: "JAIN", status: "PENDING" }, 201);
      }
      return json({});
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQuery(<MessPage />);
    expect(await screen.findByText("Rajma Chawal")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /rate 5 stars/i }));
    fireEvent.click(screen.getByRole("button", { name: /submit rating/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/mess/feedback"),
        expect.objectContaining({ method: "POST" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /request special diet/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/mess/diet-requests"),
        expect.objectContaining({ method: "POST" }),
      );
    });
  });
});
