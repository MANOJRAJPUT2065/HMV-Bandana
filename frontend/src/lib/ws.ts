import { useEffect, useRef, useState } from "react";
import { parsedEnv } from "@/config/env";
import { getAccessToken, refreshAccessToken } from "./api";
import type { WsAlertMessage } from "./types";

function resolveWsBase(): string {
  const raw = (parsedEnv.env?.wsUrl || "ws://localhost:8000/ws/alerts").replace(/\/$/, "");
  if (raw.startsWith("/") && typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}${raw}`;
  }
  return raw;
}
const WS_BASE = resolveWsBase();
const BACKOFF_MS = [1000, 2000, 5000, 10000, 30000];

export function useAlertsSocket(
  enabled: boolean,
  onMessage: (msg: WsAlertMessage) => void,
): { connected: boolean } {
  const [connected, setConnected] = useState(false);
  const seenRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      return;
    }

    let closed = false;
    let attempt = 0;
    let socket: WebSocket | null = null;
    let retryTimer: number | undefined;

    const connect = async () => {
      if (closed) return;
      let token = getAccessToken();
      if (!token) token = await refreshAccessToken();
      if (!token || closed) return;

      try {
        socket = new WebSocket(`${WS_BASE}?token=${encodeURIComponent(token)}`);
        socket.onopen = () => {
          attempt = 0;
          setConnected(true);
        };
        socket.onmessage = (event) => {
          try {
            const parsed = JSON.parse(event.data) as WsAlertMessage;
            if (!parsed?.type) return;
            const id = String(parsed.data?.id ?? "");
            const status = String(parsed.data?.status ?? "");
            const key = `${parsed.type}:${id}:${status}`;
            if (id && seenRef.current.has(key)) return;
            if (id) {
              seenRef.current.add(key);
              if (seenRef.current.size > 200) {
                const first = seenRef.current.values().next().value;
                if (first) seenRef.current.delete(first);
              }
            }
            onMessage(parsed);
          } catch {
            // Ignore malformed socket frames
          }
        };
        socket.onclose = (event) => {
          setConnected(false);
          // 4401 = bad/expired token, 4403 = role may not receive alerts: don't hammer the server
          if (event.code === 4403) {
            closed = true;
            return;
          }
          if (event.code === 4401 && attempt > 2) {
            closed = true;
            return;
          }
          if (!closed) {
            const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
            attempt += 1;
            retryTimer = window.setTimeout(() => void connect(), delay);
          }
        };
        socket.onerror = () => {
          setConnected(false);
          socket?.close();
        };
      } catch {
        setConnected(false);
        if (!closed) {
          const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
          attempt += 1;
          retryTimer = window.setTimeout(() => void connect(), delay);
        }
      }
    };

    void connect();
    return () => {
      closed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      socket?.close();
    };
  }, [enabled, onMessage]);

  return { connected };
}
