import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GuardVisitorsPage } from "@/pages/guard/GuardVisitorsPage";
import { RollCallPage } from "@/pages/warden/RollCallPage";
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

describe("Guard visitor check-in & Warden roll call", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("requires 6-digit code AND photo ID checkbox before checking in a guardian", async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const s = String(url);
      if (s.includes("/visits/check-in") && init?.method === "POST") {
        return json({
          id: 9,
          guardian: { name: "Sunita Sharma", relation: "Mother" },
          student: { id: 10, full_name: "Ananya Sharma", roll_no: "HMV24001" },
          status: "CHECKED_IN",
        });
      }
      if (s.includes("/visits")) {
        return json({
          items: [
            {
              id: 9,
              guardian: { name: "Sunita Sharma", relation: "Mother" },
              student: { id: 10, full_name: "Ananya Sharma", roll_no: "HMV24001" },
              scheduled_at: "2026-12-30T09:00:00Z",
              status: "CHECKED_IN",
            },
          ],
          total: 1,
          page: 1,
          page_size: 30,
        });
      }
      if (s.endsWith("/visits/9/check-out")) {
        return json({ id: 9, status: "CHECKED_OUT" });
      }
      return json({});
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQuery(<GuardVisitorsPage />);
    const checkInBtn = screen.getByRole("button", { name: /^check in$/i });
    expect(checkInBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/6-digit visit code/i), { target: { value: "654321" } });
    expect(checkInBtn).toBeDisabled();

    fireEvent.click(screen.getByLabelText(/photo id checked in person/i));
    expect(checkInBtn).toBeEnabled();

    fireEvent.click(checkInBtn);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/visits/check-in"),
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ visit_code: "654321" }),
        }),
      );
    });

    fireEvent.click(await screen.findByRole("button", { name: /check out/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/visits/9/check-out"),
        expect.objectContaining({ method: "POST" }),
      );
    });
  });

  it("locks ON_LEAVE students, supports Mark all present, and saves roll call", async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const s = String(url);
      if (s.includes("/hostels")) {
        return json([{ id: 1, name: "Kirti", floors: 3, curfew_time: "20:00" }]);
      }
      if (s.includes("/attendance") && (!init?.method || init.method === "GET")) {
        return json([
          {
            student: { id: 10, full_name: "Ananya", roll_no: "HMV24001" },
            room_number: "101",
            has_active_outpass: false,
            status: null,
          },
          {
            student: { id: 11, full_name: "Priya", roll_no: "HMV24002" },
            room_number: "102",
            has_active_outpass: true,
            status: "ON_LEAVE",
          },
        ]);
      }
      if (s.endsWith("/attendance") && init?.method === "POST") {
        return json({ saved: 2, on_leave: 1, absent_alerts: 0 });
      }
      return json({});
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQuery(<RollCallPage />);
    expect(await screen.findByText(/ON LEAVE \(Auto\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /mark all present/i }));
    fireEvent.click(screen.getByRole("button", { name: /save roll call/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/attendance"),
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"status":"ON_LEAVE"'),
        }),
      );
    });
  });
});
