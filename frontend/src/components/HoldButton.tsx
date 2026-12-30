import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export interface HoldButtonProps {
  holdMs?: number;
  disabled?: boolean;
  onComplete: () => void;
  ariaLabel?: string;
  children: ReactNode;
  className?: string;
}

export function HoldButton({
  holdMs = 2000,
  disabled = false,
  onComplete,
  ariaLabel = "Hold to confirm",
  children,
  className = "",
}: HoldButtonProps) {
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const cancel = useCallback(() => {
    startedAtRef.current = null;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setProgress(0);
  }, []);

  useEffect(() => cancel, [cancel]);

  const start = useCallback(() => {
    if (disabled || startedAtRef.current !== null) return;
    completedRef.current = false;
    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      completedRef.current = true;
      cancel();
      onComplete();
    }, holdMs);

    const tick = () => {
      if (startedAtRef.current === null) return;
      const pct = Math.min(1, (Date.now() - startedAtRef.current) / holdMs);
      setProgress(pct);
      if (pct < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [cancel, disabled, holdMs, onComplete]);

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="relative inline-flex h-36 w-36 items-center justify-center">
      <svg
        className="pointer-events-none absolute inset-0 h-36 w-36 -rotate-90"
        viewBox="0 0 128 128"
        aria-hidden="true"
      >
        <circle cx="64" cy="64" r={radius} fill="none" stroke="#FEE2E2" strokeWidth="8" />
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
          data-progress={progress.toFixed(2)}
        />
      </svg>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        onPointerDown={start}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onMouseDown={start}
        onMouseUp={cancel}
        onMouseLeave={cancel}
        onTouchStart={start}
        onTouchEnd={cancel}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) start();
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") cancel();
        }}
        className={
          className ||
          "flex h-28 w-28 select-none touch-none flex-col items-center justify-center rounded-full bg-red-700 text-white shadow-lg active:bg-red-800 disabled:opacity-50"
        }
      >
        {children}
      </button>
    </div>
  );
}
