import { z } from "zod";

const envSchema = z.object({
  VITE_API_BASE_URL: z
    .string()
    .refine(
      (v) => v.startsWith("/") || /^https?:\/\//.test(v),
      "VITE_API_BASE_URL must be an http(s) URL or a relative path (e.g. /api/v1)",
    ),
  VITE_WS_URL: z
    .string()
    .refine(
      (v) => v.startsWith("/") || v.startsWith("ws://") || v.startsWith("wss://"),
      "VITE_WS_URL must start with ws://, wss://, or /",
    ),
  VITE_USE_MOCKS: z.enum(["true", "false"]).default("false"),
});

export interface AppEnv {
  apiBaseUrl: string;
  wsUrl: string;
  useMocks: boolean;
}

export function parseEnv(raw: Record<string, string | undefined>): {
  env: AppEnv | null;
  error: string | null;
} {
  const result = envSchema.safeParse({
    VITE_API_BASE_URL: raw.VITE_API_BASE_URL || "http://localhost:8000/api/v1",
    VITE_WS_URL: raw.VITE_WS_URL || "ws://localhost:8000/ws/alerts",
    VITE_USE_MOCKS: raw.VITE_USE_MOCKS || "false",
  });
  if (!result.success) {
    const details = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join(" | ");
    return { env: null, error: details };
  }
  return {
    env: {
      apiBaseUrl: result.data.VITE_API_BASE_URL.replace(/\/$/, ""),
      wsUrl: result.data.VITE_WS_URL.replace(/\/$/, ""),
      useMocks: result.data.VITE_USE_MOCKS === "true",
    },
    error: null,
  };
}

export const parsedEnv = parseEnv({
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
  VITE_WS_URL: import.meta.env.VITE_WS_URL,
  VITE_USE_MOCKS: import.meta.env.VITE_USE_MOCKS,
});
