import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, CheckCircle2, ShieldX } from "lucide-react";
import { api } from "@/lib/api";
import type { GateDirection, GateScanResult } from "@/lib/types";
import { PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-controls";
import { GATE_BOARD_KEY, GuardGateBoard, ScanOutpassDetails } from "./GuardGateBoard";

/** Human text for the denial codes POST /gate/scan returns in `reason`. */
const DENIAL_REASONS: Record<string, string> = {
  INVALID_TOKEN: "Invalid QR code — not an HMV outpass.",
  TOKEN_EXPIRED: "QR expired — ask the student to refresh it on her phone.",
  TOKEN_ALREADY_USED: "This QR was already scanned — ask for a fresh one.",
  WRONG_HOSTEL: "Student belongs to another hostel.",
  NOT_APPROVED: "Outpass is not approved.",
  ALREADY_USED: "Outpass already used (student already out or returned).",
  OUTSIDE_TIME_WINDOW: "Outside the outpass time window (exit allowed from 15 min before start until end).",
  NOT_OUT: "Return scan without an exit scan.",
};

function describeReason(reason: string): string {
  return DENIAL_REASONS[reason] ?? reason;
}

export function GuardScanPage() {
  const [direction, setDirection] = useState<GateDirection>("OUT");
  const [manualToken, setManualToken] = useState("");
  const [scanning, setScanning] = useState(false);
  const [lastResult, setLastResult] = useState<GateScanResult | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ token: string; at: number } | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  const qc = useQueryClient();
  const scanMutation = useMutation({
    mutationFn: (token: string) =>
      api.post<GateScanResult>("/gate/scan", { token: token.trim(), direction }),
    onSuccess: (res) => {
      setLastResult(res);
      setManualToken("");
      void qc.invalidateQueries({ queryKey: GATE_BOARD_KEY });
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = window.setTimeout(() => setLastResult(null), 10000);
    },
  });

  const handleDecoded = (token: string) => {
    const clean = token.trim();
    const now = Date.now();
    if (lastScanRef.current && lastScanRef.current.token === clean && now - lastScanRef.current.at < 3000) {
      return;
    }
    lastScanRef.current = { token: clean, at: now };
    scanMutation.mutate(clean);
  };

  const stopCamera = async () => {
    try {
      if (scannerRef.current?.isScanning) {
        await scannerRef.current.stop();
      }
      scannerRef.current?.clear();
    } catch {
      // Ignore stop race
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      void stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const scanner = new Html5Qrcode("qr-reader");
      scannerRef.current = scanner;
      setScanning(true);
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          void stopCamera();
          handleDecoded(decodedText);
        },
        () => {
          // Ignore frame decode misses
        },
      );
    } catch {
      setScanning(false);
      setCameraError("Camera unavailable or permission denied. Use manual token entry below.");
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader
        title="Gate QR Scanner"
        subtitle="Scan student outpass QR for EXIT (OUT) or RETURN (IN). Camera requires HTTPS or localhost."
      />

      <div className="flex gap-2">
        <Button
          variant={direction === "OUT" ? "default" : "outline"}
          className="flex-1"
          onClick={() => setDirection("OUT")}
        >
          Direction: OUT (Exit)
        </Button>
        <Button
          variant={direction === "IN" ? "teal" : "outline"}
          className="flex-1"
          onClick={() => setDirection("IN")}
        >
          Direction: IN (Return)
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Camera Scanner</CardTitle>
          {scanning ? (
            <Button size="sm" variant="danger" onClick={() => void stopCamera()}>
              <CameraOff className="h-4 w-4" />
              Stop camera
            </Button>
          ) : (
            <Button size="sm" variant="teal" onClick={() => void startCamera()}>
              <Camera className="h-4 w-4" />
              Start camera
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <div
            id="qr-reader"
            className="mx-auto min-h-[220px] max-w-sm overflow-hidden rounded-2xl border border-warm-border bg-warm-subtle"
          />
          {cameraError && <p className="mt-2 text-xs text-red-700">{cameraError}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Manual Token Entry</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-2">
          <div className="min-w-[200px] flex-1">
            <Label htmlFor="qr-token">Signed QR token</Label>
            <Input
              id="qr-token"
              placeholder="Paste QR token..."
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
            />
          </div>
          <Button
            disabled={!manualToken.trim()}
            loading={scanMutation.isPending}
            onClick={() => scanMutation.mutate(manualToken)}
          >
            Verify {direction}
          </Button>
        </CardContent>
      </Card>

      {lastResult && (
        <Card
          className={`border-2 p-5 ${
            lastResult.result === "ALLOWED"
              ? "border-emerald-600 bg-emerald-50"
              : "border-red-600 bg-red-50"
          }`}
          role="status"
        >
          <div className="flex items-start gap-3">
            {lastResult.result === "ALLOWED" ? (
              <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-700" />
            ) : (
              <ShieldX className="h-8 w-8 shrink-0 text-red-700" />
            )}
            <div>
              <Badge variant={lastResult.result === "ALLOWED" ? "success" : "danger"}>
                {lastResult.result}
              </Badge>
              {lastResult.student && (
                <p className="mt-1 font-bold text-warm-text">
                  {lastResult.student.full_name}
                  {lastResult.student.roll_no ? ` (${lastResult.student.roll_no})` : ""}
                </p>
              )}
              {lastResult.reason && (
                <p className="mt-1 text-sm text-warm-muted">
                  {describeReason(lastResult.reason)}
                  {DENIAL_REASONS[lastResult.reason] && (
                    <span className="ml-1 font-mono text-xs">({lastResult.reason})</span>
                  )}
                </p>
              )}
              {lastResult.outpass_id !== null && (
                <>
                  <p className="mt-1 text-xs text-warm-muted">Outpass #{lastResult.outpass_id}</p>
                  <ScanOutpassDetails outpassId={lastResult.outpass_id} />
                </>
              )}
            </div>
          </div>
        </Card>
      )}

      <GuardGateBoard />
    </div>
  );
}
