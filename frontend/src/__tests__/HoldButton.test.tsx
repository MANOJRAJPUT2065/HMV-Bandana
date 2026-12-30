import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HoldButton } from "@/components/HoldButton";

describe("HoldButton", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("cancels if released before 2 seconds", () => {
    const onComplete = vi.fn();
    render(
      <HoldButton holdMs={2000} onComplete={onComplete} ariaLabel="Hold SOS">
        SOS
      </HoldButton>,
    );
    const btn = screen.getByRole("button", { name: "Hold SOS" });
    fireEvent.pointerDown(btn);
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    fireEvent.pointerUp(btn);
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("fires only after holding for full 2 seconds", () => {
    const onComplete = vi.fn();
    render(
      <HoldButton holdMs={2000} onComplete={onComplete} ariaLabel="Hold SOS">
        SOS
      </HoldButton>,
    );
    const btn = screen.getByRole("button", { name: "Hold SOS" });
    fireEvent.pointerDown(btn);
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(onComplete).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
