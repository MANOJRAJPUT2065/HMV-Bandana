import { useCallback, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { en } from "@/i18n/en";
import { useAuth } from "@/lib/auth";
import type { ListResponse, SosAlert, WsAlertMessage } from "@/lib/types";
import { formatIstDateTime } from "@/lib/time";
import { playAlertTone } from "@/lib/utils";
import { useAlertsSocket } from "@/lib/ws";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/form-controls";

export function LiveSosBanner() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [soundEnabled, setSoundEnabled] = useState(
    () => sessionStorage.getItem("hmv_sound_enabled") === "1",
  );

  const canSeeSos =
    user?.role === "WARDEN" ||
    user?.role === "CHIEF_WARDEN" ||
    user?.role === "GUARD";

  const onSocketMessage = useCallback(
    (msg: WsAlertMessage) => {
      if (msg.type === "SOS_NEW") {
        if (soundEnabled) playAlertTone();
        if (navigator.vibrate) navigator.vibrate([250, 100, 250]);
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("HMV Hostel Hub — SOS Alert", {
            body: "A student triggered an SOS alert. Open the app immediately.",
          });
        }
        toast.error("NEW SOS ALERT! Please respond immediately.");
      } else if (msg.type === "OUTPASS_LATE") {
        toast.warning("Outpass marked LATE — please check student status.");
      }
      void qc.invalidateQueries({ queryKey: ["sos-live"] });
      void qc.invalidateQueries({ queryKey: ["sos-list"] });
      void qc.invalidateQueries({ queryKey: ["outpasses"] });
    },
    [qc, soundEnabled],
  );

  const { connected } = useAlertsSocket(Boolean(canSeeSos), onSocketMessage);

  const sosQuery = useQuery({
    queryKey: ["sos-live"],
    queryFn: () =>
      api.get<ListResponse<SosAlert>>(
        "/sos",
        { status: "OPEN", page: 1, page_size: 10 },
        true,
      ),
    enabled: Boolean(canSeeSos),
    refetchInterval: connected ? 30000 : 10000,
  });

  const updateSos = useMutation({
    mutationFn: (payload: { id: string; status: "ACKNOWLEDGED" | "RESOLVED"; note: string }) =>
      api.patch(`/sos/${payload.id}`, { status: payload.status, note: payload.note }),
    onSuccess: () => {
      toast.success("SOS status updated.");
      void qc.invalidateQueries({ queryKey: ["sos-live"] });
      void qc.invalidateQueries({ queryKey: ["sos-list"] });
    },
  });

  if (!canSeeSos) return null;
  const openAlerts = sosQuery.data?.items || [];

  const enableSound = () => {
    setSoundEnabled(true);
    sessionStorage.setItem("hmv_sound_enabled", "1");
    playAlertTone();
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      void Notification.requestPermission();
    }
    toast.success("Alert sound enabled for this session.");
  };

  if (openAlerts.length === 0) {
    return (
      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        {!connected && <Badge variant="warning">{en.app.livePaused}</Badge>}
        {!soundEnabled && (
          <Button size="sm" variant="outline" onClick={enableSound}>
            <Volume2 className="h-4 w-4" />
            {en.app.enableSound}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div
      className="mb-4 space-y-2 rounded-2xl border-2 border-red-600 bg-red-50 p-4 shadow-md"
      role="alert"
      aria-live="assertive"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-red-900">
          <ShieldAlert className="h-5 w-5 animate-pulse" />
          <span>
            {openAlerts.length} Active SOS Alert{openAlerts.length > 1 ? "s" : ""}
          </span>
          {!connected && <Badge variant="warning">{en.app.livePaused}</Badge>}
        </div>
        <Button size="sm" variant="outline" onClick={enableSound}>
          <Volume2 className="h-4 w-4" />
          {soundEnabled ? "Test sound" : en.app.enableSound}
        </Button>
      </div>
      {openAlerts.map((alert) => (
        <div
          key={alert.id}
          className="flex flex-col gap-2 rounded-xl border border-red-200 bg-white p-3 md:flex-row md:items-center md:justify-between"
        >
          <div className="text-sm">
            <div className="flex flex-wrap items-center gap-2 font-bold text-red-900">
              <span>{alert.student_name || "Student"}</span>
              {alert.hostel_name && <Badge variant="plum">{alert.hostel_name}</Badge>}
              {alert.room_number && <Badge variant="muted">Room {alert.room_number}</Badge>}
              {alert.escalated && <Badge variant="danger">ESCALATED</Badge>}
            </div>
            <p className="text-xs text-warm-muted">
              {formatIstDateTime(alert.created_at)}
              {alert.note ? ` · ${alert.note}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Action note..."
              className="w-44"
              value={notes[alert.id] || ""}
              onChange={(e) => setNotes((p) => ({ ...p, [alert.id]: e.target.value }))}
            />
            <Button
              size="sm"
              variant="teal"
              loading={updateSos.isPending}
              onClick={() =>
                updateSos.mutate({
                  id: alert.id,
                  status: "ACKNOWLEDGED",
                  note: notes[alert.id] || "Responding now",
                })
              }
            >
              Acknowledge
            </Button>
            <Button
              size="sm"
              variant="danger"
              loading={updateSos.isPending}
              onClick={() =>
                updateSos.mutate({
                  id: alert.id,
                  status: "RESOLVED",
                  note: notes[alert.id] || "Student is safe",
                })
              }
            >
              Resolve
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
