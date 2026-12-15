"use client";

import { useEffect, useRef, useState } from "react";
import { FounderTickMark } from "@/components/tickmarks";
import { MOTION } from "@/lib/motion/tokens";

const EXIT_MS = Math.round(MOTION.dur.exit * 1000);

function ToastBody({
  message,
  detail,
  onDismiss,
  durationMs,
}: {
  message: string;
  detail?: string;
  onDismiss: () => void;
  durationMs: number;
}) {
  const [closing, setClosing] = useState(false);
  const pausedRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    timerRef.current = window.setTimeout(() => {
      if (pausedRef.current) return;
      setClosing(true);
      window.setTimeout(onDismiss, EXIT_MS);
    }, durationMs);

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [durationMs, onDismiss]);

  const handlePause = () => {
    pausedRef.current = true;
    if (timerRef.current) window.clearTimeout(timerRef.current);
  };

  const handleResume = () => {
    pausedRef.current = false;
    timerRef.current = window.setTimeout(() => {
      if (pausedRef.current) return;
      setClosing(true);
      window.setTimeout(onDismiss, EXIT_MS);
    }, 2400);
  };

  return (
    <div
      data-state={closing ? "closing" : "open"}
      onMouseEnter={handlePause}
      onMouseLeave={handleResume}
      onFocusCapture={handlePause}
      onBlurCapture={handleResume}
      className="pr-toast pointer-events-auto flex w-full items-start gap-3 rounded-[12px] border border-tick/50 bg-paper px-4 py-3 text-ink shadow-md sm:w-auto"
    >
      <FounderTickMark size={20} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold text-ink">{message}</p>
        {detail ? <p className="mt-0.5 text-[13px] text-graphite">{detail}</p> : null}
      </div>
      <button
        type="button"
        onClick={() => {
          setClosing(true);
          window.setTimeout(onDismiss, EXIT_MS);
        }}
        aria-label="Dismiss notification"
        className="pr-pressable -mr-1 -mt-1 inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[4px] text-[13px] font-medium text-graphite cursor-pointer"
      >
        Close
      </button>
    </div>
  );
}

/**
 * Status toast: enters from bottom over 200ms (--ease-out), exits over 160ms.
 * Never auto-dismisses while hovered or keyboard-focused.
 */
export function StatusToast({
  visible,
  message,
  detail,
  onDismiss,
  durationMs = 5000,
}: {
  visible: boolean;
  message: string;
  detail?: string;
  onDismiss: () => void;
  durationMs?: number;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-end sm:left-auto sm:max-w-sm"
    >
      {visible ? (
        <ToastBody
          message={message}
          detail={detail}
          onDismiss={onDismiss}
          durationMs={durationMs}
        />
      ) : null}
    </div>
  );
}
