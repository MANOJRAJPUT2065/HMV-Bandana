import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, clearTokens, setTokens } from "@/lib/api";

describe("API refresh queue", () => {
  beforeEach(() => {
    setTokens("expired-access", "valid-refresh");
  });

  afterEach(() => {
    clearTokens();
    vi.unstubAllGlobals();
  });

  it("runs only ONE refresh call when two requests get 401 simultaneously", async () => {
    let refreshCount = 0;
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const s = String(url);
      if (s.endsWith("/auth/refresh")) {
        refreshCount += 1;
        await new Promise((r) => setTimeout(r, 20));
        return new Response(
          JSON.stringify({ access_token: "fresh-access", refresh_token: "fresh-refresh" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
      if (auth === "Bearer fresh-access") {
        return new Response(JSON.stringify({ ok: true, path: s }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: { code: "UNAUTHORIZED", message: "Expired" } }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const [a, b] = await Promise.all([
      api.get<{ ok: boolean }>("/hostels", undefined, true),
      api.get<{ ok: boolean }>("/settings", undefined, true),
    ]);

    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    expect(refreshCount).toBe(1);
  });
});
