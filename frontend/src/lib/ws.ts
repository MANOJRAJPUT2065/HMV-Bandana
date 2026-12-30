import { useEffect, useState } from "react";
import { getAccessToken } from "./api";
import type { WsAlertMessage } from "./types";

const WS_BASE = (
  import.meta.env.VITE_WS_URL || "ws://localhost:8000/ws/alerts"
).replace(/\/$/, "");

export function useAlertsSocket(
  enabled: boolean,
  onMessage: (msg: WsAlertMessage) => void,
): { connected: boolean } {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      return;
    }
    const token = getAccessToken();
    if (!token) return;

    let closed = false;
    let socket: WebSocket | null = null;
    let retryTimer: number | undefined;

    const connect = () => {
      if (closed) return;
      try {
        socket = new WebSocket(`${WS_BASE}?token=${encodeURIComponent(token)}`);
        socket.onopen = () => setConnected(true);
        socket.onmessage = (event) => {
          try {
            const parsed = JSON.parse(event.data) as WsAlertMessage;
            if (parsed?.type) onMessage(parsed);
          } catch {
            // Ignore malformed socket frames
          }
        };
        socket.onclose = () => {
          setConnected(false);
          if (!closed) {
            retryTimer = window.setTimeout(connect, 5000);
          }
        };
        socket.onerror = () => {
          setConnected(false);
          socket?.close();
        };
      } catch {
        setConnected(false);
        if (!closed) retryTimer = window.setTimeout(connect, 5000);
      }
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      socket?.close();
    };
  }, [enabled, onMessage]);

  return { connected };
}
