import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PhoneCall, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { en } from "@/i18n/en";
import type { EmergencyContact, ListResponse, SosAlert } from "@/lib/types";
import { formatIstDateTime } from "@/lib/time";
import { HoldButton } from "../HoldButton";
import { Badge, statusVariant } from "../ui/badge";
import { Button } from "../ui/button";
import { Textarea } from "../ui/form-controls";

export function SosButton() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  const activeQuery = useQuery({
    queryKey: ["sos-mine-active"],
    queryFn: () =>
      api.get<ListResponse<SosAlert>>("/sos", { page: 1, page_size: 5 }, true),
    enabled: open,
    refetchInterval: open ? 5000 : false,
  });

  const contactsQuery = useQuery({
    queryKey: ["emergency-contacts"],
    queryFn: async () => {
      const res = await api.get<EmergencyContact[] | ListResponse<EmergencyContact>>(
        "/emergency-contacts",
        undefined,
        true,
      );
      return Array.isArray(res) ? res : res.items || [];
    },
    enabled: open && (failed || !navigator.onLine),
  });

  const activeAlert = activeQuery.data?.items.find((a) => a.status !== "RESOLVED");
  const wardenPhone =
    contactsQuery.data?.find((c) => c.label.toLowerCase().includes("warden"))?.phone ||
    contactsQuery.data?.[0]?.phone;

  const sendSos = async () => {
    if (sending) return;
    if (!navigator.onLine) {
      setFailed(true);
      toast.error("You are offline. Call your warden or 112 directly.");
      return;
    }
    setSending(true);
    setFailed(false);
    try {
      await api.post("/sos", { note: note.trim() || undefined });
      toast.success(en.sos.sentToast);
      setNote("");
      void qc.invalidateQueries({ queryKey: ["sos-mine-active"] });
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFailed(false);
          setOpen(true);
        }}
        aria-label={en.sos.openLabel}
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
                  {activeAlert ? en.sos.activeTitle : en.sos.title}
                </h2>
                <p className="mt-1 text-xs text-warm-muted">
                  {activeAlert
                    ? "Help has been notified. This updates every 5 seconds."
                    : en.sos.holdHint}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close SOS dialog"
                className="tap-target flex items-center justify-center rounded-full hover:bg-warm-subtle"
                onClick={() => setOpen(false)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {activeAlert ? (
              <div className="my-5 space-y-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-left text-sm">
                <div className="flex items-center gap-2">
                  <Badge variant={statusVariant(activeAlert.status)}>{activeAlert.status}</Badge>
                  {activeAlert.escalated && <Badge variant="danger">Escalated</Badge>}
                </div>
                <p className="text-xs text-warm-muted">
                  Sent at {formatIstDateTime(activeAlert.created_at)}
                </p>
                {activeAlert.note && <p className="text-sm">{activeAlert.note}</p>}
                {activeAlert.resolution_note && (
                  <p className="text-xs font-semibold text-teal-hover">
                    Update: {activeAlert.resolution_note}
                  </p>
                )}
              </div>
            ) : (
              <>
                <div className="my-5 flex justify-center">
                  <HoldButton
                    holdMs={2000}
                    disabled={sending}
                    ariaLabel="Hold for 2 seconds to send SOS"
                    onComplete={() => void sendSos()}
                  >
                    <ShieldAlert className="h-8 w-8" aria-hidden="true" />
                    <span className="mt-1 text-sm font-extrabold">
                      {sending ? en.sos.sending : en.sos.holdLabel}
                    </span>
                  </HoldButton>
                </div>
                <Textarea
                  placeholder="Optional note (location, what happened)..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="mb-3 min-h-[68px]"
                />
              </>
            )}

            {(failed || !navigator.onLine) && (
              <div className="mb-3 grid grid-cols-2 gap-2">
                {wardenPhone && (
                  <a
                    href={`tel:${wardenPhone}`}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-teal px-3 text-sm font-bold text-white hover:bg-teal-hover"
                  >
                    <PhoneCall className="h-4 w-4" />
                    {en.sos.callWarden}
                  </a>
                )}
                <a
                  href="tel:112"
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-red-700 px-3 text-sm font-bold text-white hover:bg-red-800 ${
                    wardenPhone ? "" : "col-span-2"
                  }`}
                >
                  <PhoneCall className="h-4 w-4" />
                  {en.sos.call112}
                </a>
              </div>
            )}

            <p className="text-xs text-warm-muted">
              Emergency helplines:{" "}
              <a href="tel:112" className="font-bold text-red-700 underline">
                112
              </a>{" "}
              · Women Helpline{" "}
              <a href="tel:181" className="font-bold text-plum underline">
                181
              </a>
            </p>
            <Button variant="outline" className="mt-3 w-full" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
