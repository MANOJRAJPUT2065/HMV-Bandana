import { toast } from "sonner";
import type { ApiErrorBody } from "./types";

const BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1"
).replace(/\/$/, "");

const ACCESS_KEY = "hmv_access_token";
const REFRESH_KEY = "hmv_refresh_token";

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
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens(access: string, refresh: string) {
  localStorage.setItem(ACCESS_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

let onForceLogout: (() => void) | null = null;
export function registerLogoutHandler(fn: () => void) {
  onForceLogout = fn;
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${BASE_URL}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken }),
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
  try {
    const json = (await res.json()) as Partial<ApiErrorBody> & {
      detail?: string;
    };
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
    // Non-JSON error body
  }
  return new ApiError(
    res.status,
    "HTTP_ERROR",
    res.status >= 500
      ? "Server error. Please try again in a moment."
      : "Request could not be completed.",
  );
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
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined && !isFormData) {
      headers["Content-Type"] = "application/json";
    }
    const token = tokenOverride ?? (auth ? getAccessToken() : null);
    if (auth && token) headers.Authorization = `Bearer ${token}`;

    return fetch(buildUrl(path, query), {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
    });
  };

  let res: Response;
  try {
    res = await exec();
  } catch {
    const err = new ApiError(
      0,
      "NETWORK_ERROR",
      "Cannot reach the server. Check your connection and try again.",
    );
    if (!silent) toast.error(err.message);
    throw err;
  }

  if (res.status === 401 && auth && !path.startsWith("/auth/")) {
    const fresh = await refreshAccessToken();
    if (fresh) {
      res = await exec(fresh);
    } else {
      clearTokens();
      onForceLogout?.();
      const err = new ApiError(401, "SESSION_EXPIRED", "Please sign in again.");
      if (!silent) toast.error(err.message);
      throw err;
    }
  }

  if (!res.ok) {
    const err = await parseError(res);
    if (!silent) toast.error(err.message);
    throw err;
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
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
  upload: <T>(path: string, formData: FormData) =>
    apiRequest<T>(path, { method: "POST", body: formData, isFormData: true }),
};
