"use client";

import type { CheckpointProblem, Problem } from "@/lib/api/types";
import { ExportGateLock, FounderTickMark } from "@/components/tickmarks";
import { Button } from "@/components/ui/button";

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
      className={`rounded-[6px] border p-4 space-y-4 ${
        unlocked ? "border-tick bg-tick-tint" : "border-field bg-paper"
      }`}
    >
      <div className="flex items-start gap-3">
        <ExportGateLock unlocked={unlocked} size={26} className="mt-0.5" />
        <div className="min-w-0 space-y-1">
          <h2
            id="export-gate-heading"
            className="font-display text-[20px] font-bold text-ink"
          >
            Export gate
          </h2>
          <p className="text-[15px] font-semibold text-ink tabular-nums">
            <span
              key={criticalLeft}
              data-testid="critical-left-count"
              className={`pr-counter-roll mr-1.5 font-display text-[25px] font-bold ${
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
      </div>

      <dl className="grid grid-cols-2 gap-2 border-t border-rule pt-3 text-[13px] tabular-nums">
        <div>
          <dt className="text-graphite">Critical decided</dt>
          <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-ink">
            {unlocked ? <FounderTickMark size={16} /> : null}
            <span>
              {criticalTotal - criticalLeft} / {criticalTotal}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-graphite">Warnings reviewed</dt>
          <dd className="mt-0.5 font-semibold text-ink">
            {warningsDecided} / {warningsTotal}
          </dd>
        </div>
      </dl>

      {/* 422 Problem banner directly above Export button (UI-07) */}
      {gateProblem ? (
        <div
          role="alert"
          data-testid="export-gate-problem"
          className="pr-reveal-up rounded-[5px] border border-redline bg-redline-tint p-3 text-[13px] text-ink"
        >
          <p className="font-semibold text-redline">{gateProblem.title}</p>
          <p className="mt-0.5">{gateProblem.detail}</p>
        </div>
      ) : null}

      <div className="space-y-2">
        <Button
          variant={unlocked ? "tick" : "primary"}
          className="w-full"
          disabled={!unlocked || exporting}
          onClick={onExport}
          data-testid="export-button"
        >
          {exporting ? "Exporting…" : "Export"}
        </Button>

        <p className="text-[12px] leading-[1.45] text-graphite">
          {unlocked
            ? "Every critical conflict has a decision and evidence. The server will re-verify before building your fact sheet."
            : "Decide every critical conflict with supporting evidence to unlock export."}
        </p>
      </div>
    </section>
  );
}
