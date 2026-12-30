import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    loading: false,
    user: {
      id: "u1",
      email: "student01@hmv.test",
      full_name: "Student One",
      role: "STUDENT",
      must_change_password: false,
    },
  }),
  defaultRouteFor: () => "/student",
}));

describe("ProtectedRoute (role check)", () => {
  it("shows 403 access denied message when role does not match", () => {
    render(
      <MemoryRouter>
        <ProtectedRoute roles={["CHIEF_WARDEN"]}>
          <div>Secret chief content</div>
        </ProtectedRoute>
      </MemoryRouter>,
    );
    expect(screen.getByText(/you don't have access/i)).toBeInTheDocument();
    expect(screen.queryByText("Secret chief content")).not.toBeInTheDocument();
  });
});
