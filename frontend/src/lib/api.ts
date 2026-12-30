import { toast } from "sonner";
import { parsedEnv } from "@/config/env";
import { formatRateLimitMessage, httpStatusMessage } from "@/lib/errors";
import type { ApiErrorBody } from "@/lib/types";

const BASE_URL = (parsedEnv.env?.apiBaseUrl || "http://localhost:8000/api/v1").replace(/\/$/, "");
const REFRESH_KEY = "hmv_refresh_token";
const REQUEST_TIMEOUT_MS = 15_000;

/** Access token lives in memory ONLY (never written to localStorage). */
let inMemoryAccessToken: string | null = null;

export class ApiError extends Error {
  code: string;
  status: number;
  fields: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function getRefreshToken(): string | null {
  try {
    return localStorage.getItem(REFRESH_KEY);
  } catch {
    return null;
  }
}

export function setTokens(access: string, refresh?: string) {
  inMemoryAccessToken = access;
  if (refresh) {
    try {
      localStorage.setItem(REFRESH_KEY, refresh);
    } catch {
      // Storage unavailable (private mode)
    }
  }
}

export function clearTokens() {
  inMemoryAccessToken = null;
  try {
    localStorage.removeItem(REFRESH_KEY);
  } catch {
    // Ignore storage errors
  }
}

let onForceLogout: (() => void) | null = null;
export function registerLogoutHandler(fn: () => void) {
  onForceLogout = fn;
}

let refreshPromise: Promise<string | null> | null = null;

/** Single-flight refresh: concurrent 401s share ONE POST /auth/refresh call. */
export async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const res = await fetch(`${BASE_URL}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken }),
          signal: controller.signal,
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          access_token: string;
          refresh_token?: string;
        };
        setTokens(data.access_token, data.refresh_token || refreshToken);
        return data.access_token;
      } catch {
        return null;
      } finally {
        window.clearTimeout(timer);
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  auth?: boolean;
  silent?: boolean;
  isFormData?: boolean;
}

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>,
): string {
  const url = `${BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== "") {
      params.set(k, String(v));
    }
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function parseError(res: Response): Promise<ApiError> {
  if (res.status === 429) {
    const retryAfter = res.headers.get("Retry-After");
    let serverMsg: string | undefined;
    try {
      const json = (await res.json()) as Partial<ApiErrorBody>;
      serverMsg = json.error?.message;
    } catch {
      // Ignore parse failure
    }
    return new ApiError(
      429,
      "RATE_LIMITED",
      retryAfter ? formatRateLimitMessage(retryAfter) : serverMsg || formatRateLimitMessage(),
    );
  }
  try {
    const json = (await res.json()) as Partial<ApiErrorBody> & { detail?: string };
    if (json.error?.message) {
      return new ApiError(
        res.status,
        json.error.code || "REQUEST_FAILED",
        json.error.message,
        json.error.fields || {},
      );
    }
    if (typeof json.detail === "string") {
      return new ApiError(res.status, "REQUEST_FAILED", json.detail);
    }
  } catch {
    // Non-JSON response
  }
  return new ApiError(res.status, "HTTP_ERROR", httpStatusMessage(res.status));
}

export async function apiRequest<T>(
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  const {
    method = "GET",
    body,
    query,
    auth = true,
    silent = false,
    isFormData = false,
  } = opts;

  const exec = async (tokenOverride?: string | null): Promise<Response> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (body !== undefined && !isFormData) {
        headers["Content-Type"] = "application/json";
      }
      const token = tokenOverride ?? (auth ? getAccessToken() : null);
      if (auth && token) headers.Authorization = `Bearer ${token}`;

      return await fetch(buildUrl(path, query), {
        method,
        headers,
        body:
          body === undefined
            ? undefined
            : isFormData
              ? (body as FormData)
              : JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      window.clearTimeout(timer);
    }
  };

  let res: Response;
  try {
    res = await exec();
  } catch (err) {
    const timedOut = (err as { name?: string })?.name === "AbortError";
    const apiErr = new ApiError(
      0,
      timedOut ? "TIMEOUT" : "NETWORK_ERROR",
      timedOut
        ? "Can't reach server (request timed out). Please retry."
        : "Can't reach server. Check your connection and retry.",
    );
    if (!silent) toast.error(apiErr.message);
    throw apiErr;
  }

  if (res.status === 401 && auth && !path.startsWith("/auth/")) {
    const fresh = await refreshAccessToken();
    if (fresh) {
      res = await exec(fresh);
    } else {
      clearTokens();
      onForceLogout?.();
      const apiErr = new ApiError(401, "SESSION_EXPIRED", "Please sign in again.");
      if (!silent) toast.error(apiErr.message);
      throw apiErr;
    }
  }

  if (!res.ok) {
    const apiErr = await parseError(res);
    if (!silent) toast.error(apiErr.message);
    throw apiErr;
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

/**
 * Fetch an authenticated file (e.g. a complaint photo) as a Blob.
 * Accepts a path relative to the API base ("/complaints/5/photo") or the full
 * server path the backend returns ("/api/v1/complaints/5/photo"). Refreshes the token once on 401.
 */
export async function fetchBlob(path: string): Promise<Blob> {
  const basePath = new URL(BASE_URL).pathname.replace(/\/$/, "");
  const rel = basePath && path.startsWith(basePath) ? path.slice(basePath.length) : path;
  const get = (token: string | null) =>
    fetch(buildUrl(rel), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  let res = await get(getAccessToken());
  if (res.status === 401) {
    const fresh = await refreshAccessToken();
    if (!fresh) {
      clearTokens();
      onForceLogout?.();
      throw new ApiError(401, "SESSION_EXPIRED", "Please sign in again.");
    }
    res = await get(fresh);
  }
  if (!res.ok) throw await parseError(res);
  return res.blob();
}

export const api = {
  get: <T>(
    path: string,
    query?: Record<string, string | number | boolean | undefined | null>,
    silent = false,
  ) => apiRequest<T>(path, { method: "GET", query, silent }),
  post: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { method: "POST", body, ...opts }),
  put: <T>(path: string, body?: unknown) =>
    apiRequest<T>(path, { method: "PUT", body }),
  patch: <T>(path: string, body?: unknown) =>
    apiRequest<T>(path, { method: "PATCH", body }),
  delete: <T>(path: string) => apiRequest<T>(path, { method: "DELETE" }),
  blob: (path: string) => fetchBlob(path),
  upload: <T>(path: string, formData: FormData) =>
    apiRequest<T>(path, { method: "POST", body: formData, isFormData: true }),
};
