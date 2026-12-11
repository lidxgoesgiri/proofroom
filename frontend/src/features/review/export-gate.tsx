"use client";

import Link from "next/link";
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
  onExport,
}: {
  criticalTotal: number;
  criticalLeft: number;
  warningsTotal: number;
  warningsDecided: number;
  exporting: boolean;
  gateProblem: Problem | CheckpointProblem | null;
  onExport: () => void;
}) {
  const unlocked = criticalLeft === 0;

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
              {unlocked
                ? "All critical conflicts verified with evidence. Server will re-verify on export."
                : "Decide every critical conflict with primary evidence to unlock export."}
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
        </div>
      ) : null}
    </section>
  );
}
