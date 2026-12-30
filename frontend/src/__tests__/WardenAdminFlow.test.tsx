import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FeesManagePage } from "@/pages/warden/FeesManagePage";
import { NoticesManagePage } from "@/pages/warden/NoticesManagePage";
import { renderWithQuery } from "@/test/renderWithQuery";

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    user: { id: 2, full_name: "Warden Kirti", role: "WARDEN", hostel_id: 1, hostel_name: "Kirti" },
  }),
}));

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Warden Fees & Notices flows", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("toggles a fee record between PENDING and PAID", async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const s = String(url);
      if (s.includes("/students")) {
        return json({ items: [], total: 0, page: 1, page_size: 100 });
      }
      if (s.includes("/fees") && (!init?.method || init.method === "GET")) {
        return json({
          items: [
            {
              id: 5,
              student: { id: 10, full_name: "Ananya", roll_no: "HMV24001" },
              semester: "Sem 2 (2026-27)",
              amount: 35000,
              due_date: "2027-01-15",
              status: "PENDING",
              overdue: false,
            },
          ],
          total: 1,
          page: 1,
          page_size: 50,
        });
      }
      if (s.endsWith("/fees/5") && init?.method === "PATCH") {
        return json({ id: 5, status: "PAID" });
      }
      return json({});
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQuery(<FeesManagePage />);
    expect(await screen.findByText(/Sem 2 \(2026-27\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /mark paid/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/fees/5"),
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ status: "PAID" }),
        }),
      );
    });
  });

  it("publishes a notice and deletes after confirmation", async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const s = String(url);
      if (s.includes("/notices") && (!init?.method || init.method === "GET")) {
        return json({
          items: [
            {
              id: 12,
              hostel_id: 1,
              title: "Water maintenance",
              body: "Tank cleaning tomorrow morning.",
              pinned: false,
              author_name: "Warden Kirti",
              created_at: "2026-12-30T05:00:00Z",
              expires_at: null,
            },
          ],
          total: 1,
          page: 1,
          page_size: 50,
        });
      }
      if (s.endsWith("/notices") && init?.method === "POST") {
        return json({ id: 13 }, 201);
      }
      if (s.endsWith("/notices/12") && init?.method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      return json({});
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQuery(<NoticesManagePage />);
    expect(await screen.findByText("Water maintenance")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/title/i), { target: { value: "Hostel meeting" } });
    fireEvent.change(screen.getByLabelText(/message/i), { target: { value: "Common room at 6 PM" } });
    fireEvent.click(screen.getByRole("button", { name: /publish notice/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/notices"),
        expect.objectContaining({ method: "POST" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /delete notice/i }));
    fireEvent.click(screen.getByRole("button", { name: /^delete$/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/notices/12"),
        expect.objectContaining({ method: "DELETE" }),
      );
    });
  });
});
