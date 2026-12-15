"use client";

import Link from "next/link";
import { isCheckpointProblem } from "@/lib/api/client";
import type { CheckpointProblem, Problem } from "@/lib/api/types";
import { ExportGateLock, FounderTickMark } from "@/components/tickmarks";
import { Button } from "@/components/ui/button";

// The run itself can no longer be exported; a new run is the only way forward.
const RERUN_PROBLEMS = new Set([
  "/problems/run-expired",
  "/problems/signature-invalid",
  "/problems/rules-version-mismatch",
]);

export function ExportGate({
  criticalTotal,
  criticalLeft,
  warningsTotal,
  warningsDecided,
  exporting,
  gateProblem,
  hasClashes = false,
  onExport,
  onSelectConflict,
}: {
  criticalTotal: number;
  criticalLeft: number;
  warningsTotal: number;
  warningsDecided: number;
  exporting: boolean;
  gateProblem: Problem | CheckpointProblem | null;
  /** Some decisions give one document figure different values: export will answer 422 until one changes. */
  hasClashes?: boolean;
  onExport: () => void;
  /** Opens a conflict's card from the list of rejected decisions. */
  onSelectConflict?: (conflictId: string) => void;
}) {
  const unlocked = criticalLeft === 0;
  const rejected = gateProblem && isCheckpointProblem(gateProblem) ? gateProblem.invalid_decisions : [];

  return (
    <section
      aria-labelledby="export-gate-heading"
      className={`workpaper-sheet overflow-hidden transition-colors ${
        unlocked ? "border-tick/50 bg-tick-tint" : "border-rule bg-paper"
      }`}
    >
      <div className="flex flex-col justify-between gap-4 p-4 sm:px-6 sm:py-4 lg:flex-row lg:items-center">
        {/* Left: Lock state + Rolling critical counter */}
        <div className="flex items-center gap-3.5">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${
              unlocked
                ? "border-tick/40 bg-paper"
                : "border-rule bg-sheet-raised"
            }`}
          >
            <ExportGateLock unlocked={unlocked} size={20} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 id="export-gate-heading" className="sr-only">
                Export gate
              </h2>
              <p className="text-[15px] font-semibold text-ink tabular-nums">
                <span
                  key={criticalLeft}
                  data-testid="critical-left-count"
                  className={`pr-counter-roll mr-1.5 font-mono text-[22px] font-semibold ${
                    unlocked ? "text-tick" : "text-redline"
                  }`}
                >
                  {criticalLeft}
                </span>
                <span>
                  {criticalLeft === 1
                    ? "critical conflict left"
                    : "critical conflicts left"}
                </span>
              </p>
            </div>
            <p className="text-[12.5px] text-graphite">
              {!unlocked
                ? "Decide every critical conflict with primary evidence to unlock export."
                : hasClashes
                  ? "Resolve disagreeing decisions before export."
                  : "All critical conflicts verified with evidence. Server will re-verify on export."}
            </p>
          </div>
        </div>

        {/* Right: Metrics + Export CTA */}
        <div className="flex flex-wrap items-center gap-4 lg:gap-5">
          <dl className="flex items-center gap-5 border-rule text-[12.5px] tabular-nums lg:border-r lg:pr-5">
            <div>
              <dt className="text-muted">Critical</dt>
              <dd className="mt-0.5 flex items-center gap-1.5 font-mono font-medium text-ink">
                {unlocked ? <FounderTickMark size={15} /> : null}
                <span>
                  {criticalTotal - criticalLeft}/{criticalTotal}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-muted">Warnings</dt>
              <dd className="mt-0.5 font-mono font-medium text-ink">
                {warningsDecided}/{warningsTotal}
              </dd>
            </div>
          </dl>

          <Button
            variant={unlocked ? "tick" : "primary"}
            size="default"
            className="min-w-[136px]"
            disabled={!unlocked || exporting}
            aria-busy={exporting}
            onClick={onExport}
            data-testid="export-button"
          >
            {exporting ? "Exporting…" : "Export"}
          </Button>
        </div>
      </div>

      {/* 422 Problem banner directly inside Export Gate (UI-07) */}
      {gateProblem ? (
        <div
          role="alert"
          data-testid="export-gate-problem"
          className="pr-reveal-up border-t border-redline/40 bg-redline-tint px-4 py-3 text-[13px] text-ink sm:px-6"
        >
          <span className="font-semibold text-redline">{gateProblem.title}:</span>{" "}
          <span>{gateProblem.detail}</span>
          {RERUN_PROBLEMS.has(gateProblem.type) ? (
            <>
              {" "}
              <Link
                href="/workspace"
                data-testid="rerun-link"
                className="font-medium text-ink underline underline-offset-2"
              >
                Start a new check
              </Link>
            </>
          ) : null}
          {rejected.length > 0 ? (
            <ul className="mt-2 space-y-1.5">
              {rejected.map((item) => (
                <li key={item.conflict_id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <button
                    type="button"
                    aria-label={`Go to ${item.conflict_id}`}
                    onClick={() => onSelectConflict?.(item.conflict_id)}
                    className="pr-pressable min-h-[28px] shrink-0 cursor-pointer rounded-full border border-redline/40 bg-paper px-2.5 font-mono text-[12px] font-medium text-ink hover:border-ink"
                  >
                    {item.conflict_id}
                  </button>
                  <span>{item.messages.join(" ")}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
