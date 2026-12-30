import { useCallback, useEffect, useRef, useState } from "react";
import { ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "../ui/button";
import { Textarea } from "../ui/form-controls";

const HOLD_MS = 2000;

export function SosButton() {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [progress, setProgress] = useState(0);
  const [sending, setSending] = useState(false);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const sentRef = useRef(false);

  const stopHold = useCallback(() => {
    startRef.current = null;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setProgress(0);
  }, []);

  useEffect(() => () => stopHold(), [stopHold]);

  const sendSos = useCallback(async () => {
    if (sentRef.current) return;
    sentRef.current = true;
    setSending(true);
    try {
      await api.post("/sos", { note: note.trim() || undefined });
      toast.success(
        "SOS sent. Your hostel warden, gate guard and chief warden have been alerted.",
      );
      setNote("");
      setOpen(false);
    } catch {
      // Toast already displayed by api client
    } finally {
      setSending(false);
      stopHold();
      window.setTimeout(() => {
        sentRef.current = false;
      }, 1500);
    }
  }, [note, stopHold]);

  const startHold = () => {
    if (sending) return;
    startRef.current = performance.now();
    const tick = (now: number) => {
      if (startRef.current === null) return;
      const pct = Math.min(1, (now - startRef.current) / HOLD_MS);
      setProgress(pct);
      if (pct >= 1) {
        void sendSos();
      } else {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open emergency SOS alert"
        className="sos-pulse fixed bottom-20 right-4 z-40 flex h-16 w-16 flex-col items-center justify-center rounded-full bg-red-700 text-white shadow-lg transition-transform hover:scale-105 active:scale-95 md:bottom-6 md:right-6"
      >
        <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        <span className="text-[10px] font-extrabold tracking-wider">SOS</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sos-dialog-title"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
            <div className="flex items-start justify-between">
              <div className="text-left">
                <h2 id="sos-dialog-title" className="text-xl font-bold text-red-800">
                  Emergency SOS
                </h2>
                <p className="mt-1 text-xs text-warm-muted">
                  Hold the red button for 2 seconds to alert your warden, guard and chief warden immediately.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close SOS dialog"
                className="tap-target flex items-center justify-center rounded-full hover:bg-warm-subtle"
                onClick={() => {
                  stopHold();
                  setOpen(false);
                }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="my-5 flex justify-center">
              <div className="relative flex h-36 w-36 items-center justify-center">
                <svg className="absolute inset-0 h-36 w-36 -rotate-90" viewBox="0 0 128 128">
                  <circle
                    cx="64"
                    cy="64"
                    r={radius}
                    fill="none"
                    stroke="#FEE2E2"
                    strokeWidth="8"
                  />
                  <circle
                    cx="64"
                    cy="64"
                    r={radius}
                    fill="none"
                    stroke="#B91C1C"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <button
                  type="button"
                  disabled={sending}
                  onPointerDown={startHold}
                  onPointerUp={stopHold}
                  onPointerLeave={stopHold}
                  onPointerCancel={stopHold}
                  onKeyDown={(e) => {
                    if ((e.key === " " || e.key === "Enter") && !e.repeat) startHold();
                  }}
                  onKeyUp={stopHold}
                  className="flex h-28 w-28 select-none touch-none flex-col items-center justify-center rounded-full bg-red-700 text-white shadow-lg active:bg-red-800"
                >
                  <ShieldAlert className="h-8 w-8" aria-hidden="true" />
                  <span className="mt-1 text-sm font-extrabold">
                    {sending ? "SENDING..." : progress > 0 ? "KEEP HOLDING" : "HOLD 2s"}
                  </span>
                </button>
              </div>
            </div>

            <Textarea
              placeholder="Optional note (location, what happened)..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mb-4 min-h-[68px]"
            />

            <p className="text-xs text-warm-muted">
              For life-threatening emergencies also dial <strong>112</strong> or Women Helpline{" "}
              <strong>181</strong>.
            </p>
            <Button
              variant="outline"
              className="mt-3 w-full"
              onClick={() => {
                stopHold();
                setOpen(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
