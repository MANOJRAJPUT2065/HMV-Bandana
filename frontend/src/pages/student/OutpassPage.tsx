import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { QRCodeSVG } from "qrcode.react";
import { Clock, Navigation, QrCode, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ListResponse, Outpass, OutpassQr, Settings } from "@/lib/types";
import { useAuth } from "@/lib/auth";
import { formatEnum } from "@/lib/utils";
import { en } from "@/i18n/en";
import {
  formatIstDateTime,
  todayIstDate,
  toIstIso,
  validateLocalOutpassAgainstCurfew,
} from "@/lib/time";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/form-controls";

const schema = z
  .object({
    type: z.enum(["LOCAL", "HOME"]),
    destination: z.string().trim().min(2, "Enter your destination"),
    reason: z.string().trim().min(3, "Enter a short reason"),
    start_at: z.string().min(1, "Select start date & time"),
    end_at: z.string().min(1, "Select return date & time"),
  })
  .refine((d) => new Date(toIstIso(d.end_at)) > new Date(toIstIso(d.start_at)), {
    path: ["end_at"],
    message: "Return time must be after departure time",
  });

type FormValues = z.infer<typeof schema>;

/** QR tokens live 60 s on the server; refresh a little before that. */
const QR_TTL_SECONDS = 60;
const QR_REFRESH_MS = 50_000;

/** Turns an "HH:MM" time input into the next such moment (IST) as ISO 8601 with offset. */
function etaToIso(hhmm: string): string {
  const today = toIstIso(`${todayIstDate()}T${hhmm}`);
  const d = new Date(today);
  if (d.getTime() > Date.now()) return today;
  return new Date(d.getTime() + 24 * 60 * 60 * 1000).toISOString();
}

function defaultEtaIso(): string {
  return new Date(Date.now() + 15 * 60 * 1000).toISOString();
}

function LiveQrModal({ outpassId, onClose }: { outpassId: number; onClose: () => void }) {
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [fetchedAt, setFetchedAt] = useState<number>(() => Date.now());
  const qrQuery = useQuery({
    queryKey: ["outpass-qr", outpassId],
    queryFn: async () => {
      const data = await api.get<OutpassQr>(`/outpasses/${outpassId}/qr`);
      setFetchedAt(Date.now());
      return data;
    },
    refetchInterval: QR_REFRESH_MS,
  });

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void qrQuery.refetch();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [qrQuery]);

  useEffect(() => {
    // Time from the moment we fetched (immune to wrong phone clocks).
    const expiresAt = fetchedAt + QR_TTL_SECONDS * 1000;
    const timer = window.setInterval(() => {
      setSecondsLeft(Math.max(0, Math.round((expiresAt - Date.now()) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [fetchedAt]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
    >
      <Card className="w-full max-w-sm p-6 text-center">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-bold text-plum">Gate Pass QR</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR code"
            className="tap-target flex items-center justify-center rounded-full hover:bg-warm-subtle"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {qrQuery.isLoading && <LoadingState />}
        {qrQuery.isError && <ErrorState onRetry={() => qrQuery.refetch()} />}
        {qrQuery.data && (
          <>
            <div className="mx-auto my-3 inline-flex rounded-2xl border border-warm-border bg-white p-4">
              <QRCodeSVG value={qrQuery.data.token} size={220} />
            </div>
            <p className="flex items-center justify-center gap-1.5 text-sm font-semibold text-teal-hover">
              <Clock className="h-4 w-4" />
              Auto-refreshes every 50s · {secondsLeft}s valid
            </p>
            <p className="mt-1.5 text-xs font-medium text-plum">{en.outpass.brightnessTip}</p>
            <p className="mt-1 text-xs text-warm-muted">
              Show this live code to the hostel gate guard. Screenshots expire quickly.
            </p>
            <Button variant="outline" className="mt-4 w-full" onClick={() => qrQuery.refetch()}>
              Refresh now
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}

export function OutpassPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [qrId, setQrId] = useState<number | null>(null);
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [etaMap, setEtaMap] = useState<Record<number, string>>({});

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { type: "LOCAL" },
  });
  const selectedType = watch("type");

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: () => api.get<Settings>("/settings", undefined, true),
  });
  const curfewTime = settingsQuery.data?.hostels.find((h) => h.hostel_id === user?.hostel_id)
    ?.curfew_time;

  const listQuery = useQuery({
    queryKey: ["outpasses", "mine", page],
    queryFn: () =>
      api.get<ListResponse<Outpass>>("/outpasses", { mine: true, page, page_size: 20 }),
  });

  const createMutation = useMutation({
    mutationFn: (v: FormValues) => {
      if (v.type === "LOCAL" && curfewTime) {
        const err = validateLocalOutpassAgainstCurfew(v.start_at, v.end_at, curfewTime);
        if (err) {
          toast.error(err);
          throw new Error(err);
        }
      }
      return api.post<Outpass>("/outpasses", {
        type: v.type,
        start_at: toIstIso(v.start_at),
        end_at: toIstIso(v.end_at),
        destination: v.destination,
        reason: v.reason,
      });
    },
    onSuccess: () => {
      toast.success("Outpass request submitted.");
      reset({ type: "LOCAL", destination: "", reason: "", start_at: "", end_at: "" });
      void qc.invalidateQueries({ queryKey: ["outpasses"] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: number) => api.post(`/outpasses/${id}/cancel`),
    onSuccess: () => {
      toast.success("Outpass cancelled.");
      setCancelId(null);
      void qc.invalidateQueries({ queryKey: ["outpasses"] });
    },
  });

  const onMyWayMutation = useMutation({
    mutationFn: (p: { id: number; eta: string }) =>
      api.post(`/outpasses/${p.id}/on-my-way`, { eta: p.eta }),
    onSuccess: () => {
      toast.success("Your warden has received your ETA.");
      void qc.invalidateQueries({ queryKey: ["outpasses"] });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Outpass & Safe Return"
        subtitle="LOCAL returns before hostel curfew; HOME needs guardian confirmation."
      />

      <Card>
        <CardHeader>
          <CardTitle>Apply for Outpass</CardTitle>
          <CardDescription>
            {selectedType === "HOME"
              ? "Your warden will confirm with your guardian before approving."
              : `Same-day outing — must return before hostel curfew (${curfewTime ?? "20:00"}).`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit((v) => createMutation.mutate(v))}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div>
              <Label htmlFor="op-type">Outpass type</Label>
              <Select id="op-type" {...register("type")}>
                <option value="LOCAL">LOCAL (same day)</option>
                <option value="HOME">HOME (overnight / multi-day)</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="op-dest">Destination</Label>
              <Input
                id="op-dest"
                placeholder="Model Town Market / Home city"
                {...register("destination")}
              />
              <FieldError message={errors.destination?.message} />
            </div>
            <div>
              <Label htmlFor="op-start">Departure</Label>
              <Input id="op-start" type="datetime-local" {...register("start_at")} />
              <FieldError message={errors.start_at?.message} />
            </div>
            <div>
              <Label htmlFor="op-end">Expected return</Label>
              <Input id="op-end" type="datetime-local" {...register("end_at")} />
              <FieldError message={errors.end_at?.message} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="op-reason">Reason</Label>
              <Textarea id="op-reason" placeholder="Short reason for going out" {...register("reason")} />
              <FieldError message={errors.reason?.message} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" loading={createMutation.isPending}>
                Submit Outpass Request
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div>
        <h2 className="mb-3 text-lg font-bold">My Outpasses</h2>
        {listQuery.isLoading && <LoadingState />}
        {listQuery.isError && <ErrorState onRetry={() => listQuery.refetch()} />}
        {listQuery.data && listQuery.data.items.length === 0 && (
          <EmptyState title="No outpasses yet" description="Apply above whenever you plan to step out." />
        )}
        {listQuery.data && listQuery.data.items.length > 0 && (
          <div className="space-y-3">
            {listQuery.data.items.map((op) => (
              <Card key={op.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={statusVariant(op.status)}>{formatEnum(op.status)}</Badge>
                      <Badge variant="plum">{op.type}</Badge>
                      {op.type === "HOME" && op.guardian_confirmed && (
                        <Badge variant="teal">Guardian confirmed</Badge>
                      )}
                    </div>
                    <p className="font-bold">{op.destination}</p>
                    <p className="text-xs text-warm-muted">
                      {formatIstDateTime(op.start_at)} → {formatIstDateTime(op.end_at)}
                    </p>
                    {op.decision_note && (
                      <p className="text-xs text-warm-muted">Warden note: {op.decision_note}</p>
                    )}
                    {op.eta && (
                      <p className="text-xs font-semibold text-teal-hover">ETA shared: {formatIstDateTime(op.eta)}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(op.status === "APPROVED" || op.status === "OUT" || op.status === "LATE") && (
                      <Button size="sm" variant="teal" onClick={() => setQrId(op.id)}>
                        <QrCode className="h-4 w-4" />
                        Live QR
                      </Button>
                    )}
                    {(op.status === "PENDING" || op.status === "APPROVED") && (
                      <Button size="sm" variant="outline" onClick={() => setCancelId(op.id)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>

                {(op.status === "OUT" || op.status === "LATE") && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-warm-border pt-3">
                    <Input
                      type="time"
                      aria-label="Expected arrival time"
                      title="Expected arrival time (leave empty for 15 mins from now)"
                      className="max-w-xs"
                      value={etaMap[op.id] || ""}
                      onChange={(e) => setEtaMap((p) => ({ ...p, [op.id]: e.target.value }))}
                    />
                    <Button
                      size="sm"
                      loading={onMyWayMutation.isPending}
                      onClick={() =>
                        onMyWayMutation.mutate({
                          id: op.id,
                          eta: etaMap[op.id] ? etaToIso(etaMap[op.id]) : defaultEtaIso(),
                        })
                      }
                    >
                      <Navigation className="h-4 w-4" />
                      I&apos;m on my way
                    </Button>
                  </div>
                )}
              </Card>
            ))}
            <Pagination
              page={listQuery.data.page}
              pageSize={listQuery.data.page_size}
              total={listQuery.data.total}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {qrId && <LiveQrModal outpassId={qrId} onClose={() => setQrId(null)} />}
      <ConfirmDialog
        open={Boolean(cancelId)}
        title="Cancel this outpass?"
        description="You'll need to submit a new request if your plans change again."
        confirmLabel="Cancel outpass"
        loading={cancelMutation.isPending}
        onCancel={() => setCancelId(null)}
        onConfirm={() => cancelId && cancelMutation.mutate(cancelId)}
      />
    </div>
  );
}
