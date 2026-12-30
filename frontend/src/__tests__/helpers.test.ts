import { describe, expect, it } from "vitest";
import {
  formatIstDateTime,
  qrRefreshDelayMs,
  validateLocalOutpassAgainstCurfew,
} from "@/lib/time";
import { MAX_PHOTO_BYTES, validatePhoto } from "@/lib/image";

describe("India time formatting", () => {
  it("always formats timestamps in Asia/Kolkata regardless of system timezone", () => {
    // 2026-12-30T14:45:00Z == 30 Dec 2026, 8:15 PM IST
    expect(formatIstDateTime("2026-12-30T14:45:00Z")).toBe("30 Dec 2026, 8:15 PM");
  });
});

describe("QR refresh timing", () => {
  it("refreshes at 75% of ttl_seconds and defaults to 60s", () => {
    expect(qrRefreshDelayMs(60)).toBe(45_000);
    expect(qrRefreshDelayMs(80)).toBe(60_000);
    expect(qrRefreshDelayMs(undefined)).toBe(45_000);
  });
});

describe("LOCAL outpass curfew validation", () => {
  it("rejects return after curfew from settings (not a hardcoded value)", () => {
    expect(
      validateLocalOutpassAgainstCurfew("2026-12-30T15:00", "2026-12-30T19:30", "19:00"),
    ).toMatch(/19:00/);
    expect(
      validateLocalOutpassAgainstCurfew("2026-12-30T15:00", "2026-12-30T19:30", "20:00"),
    ).toBeNull();
  });

  it("rejects overnight LOCAL outpass", () => {
    expect(
      validateLocalOutpassAgainstCurfew("2026-12-30T18:00", "2026-12-31T09:00", "20:00"),
    ).toMatch(/same day/i);
  });
});

describe("Complaint photo validation", () => {
  it("rejects unsupported file types", () => {
    const file = new File(["hello"], "doc.pdf", { type: "application/pdf" });
    expect(validatePhoto(file)).toMatch(/JPG or PNG/i);
  });

  it("rejects photos larger than 2 MB", () => {
    const big = new File([new Uint8Array(MAX_PHOTO_BYTES + 1)], "huge.jpg", {
      type: "image/jpeg",
    });
    expect(validatePhoto(big)).toMatch(/2 MB/i);
  });

  it("accepts valid JPG <= 2 MB", () => {
    const ok = new File([new Uint8Array(1024)], "pic.jpg", { type: "image/jpeg" });
    expect(validatePhoto(ok)).toBeNull();
  });
});
