"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import type { Usage } from "@/lib/api/types";
import { Badge } from "@/components/ui/badge";

export type AppStep = "read" | "check" | "decide";

const STEPS: { id: AppStep; label: string; index: number }[] = [
  { id: "read", label: "Read", index: 0 },
  { id: "check", label: "Check", index: 1 },
  { id: "decide", label: "Decide", index: 2 },
];

export function AppHeader({
  activeStep,
  runId,
  usage,
  factCount,
  onStepSelect,
}: {
  activeStep: AppStep;
  runId?: string;
  usage?: Usage;
  factCount?: number;
  onStepSelect?: (step: AppStep) => void;
}) {
  const activeIdx = STEPS.findIndex((s) => s.id === activeStep);

  return (
    <header className="no-print sticky top-0 z-40 border-b border-rule bg-sheet/95 backdrop-blur-xs">
      <div className="workpaper-container flex min-h-[var(--header-height)] flex-wrap items-center justify-between gap-3 py-2">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 font-display text-[22px] font-bold tracking-tight text-ink no-underline"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-6 w-6 items-center justify-center rounded-full border-[1.75px] border-ink bg-paper text-[12px] font-bold"
            >
              P
            </span>
            <span translate="no">Proofroom</span>
          </Link>

          <nav aria-label="Workflow steps" className="relative">
            <ol className="relative grid grid-cols-3 rounded-[5px] border border-rule bg-paper p-0.5">
              <li
                aria-hidden="true"
                className="pr-stepper-indicator pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-[4px] bg-ink"
                style={{ transform: `translateX(${activeIdx * 100}%)` }}
              />
              {STEPS.map((step) => {
                const isActive = step.id === activeStep;
                const sharedClass = cn(
                  "relative z-10 inline-flex min-h-[38px] min-w-[78px] items-center justify-center px-3 text-[14px] font-medium transition-colors",
                  isActive ? "text-paper" : "text-graphite",
                );

                return (
                  <li key={step.id} className="flex">
                    {step.id === "read" ? (
                      <Link
                        href="/#start"
                        aria-current={isActive ? "step" : undefined}
                        className={cn(sharedClass, "w-full no-underline")}
                      >
                        {step.label}
                      </Link>
                    ) : onStepSelect ? (
                      <button
                        type="button"
                        onClick={() => onStepSelect(step.id)}
                        aria-current={isActive ? "step" : undefined}
                        className={cn(sharedClass, "w-full cursor-pointer")}
                      >
                        {step.label}
                      </button>
                    ) : (
                      <span
                        aria-current={isActive ? "step" : undefined}
                        className={cn(sharedClass, "w-full")}
                      >
                        {step.label}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[13px] text-graphite tabular-nums">
          {runId ? <Badge tone="neutral">{runId}</Badge> : null}
          {typeof factCount === "number" ? (
            <Badge tone="neutral">{factCount} facts</Badge>
          ) : null}
          {usage ? (
            <Badge tone="neutral">
              {usage.mode === "cache"
                ? "Cached demo"
                : `${usage.mode} · ${usage.llm_calls} calls · ${usage.tokens.toLocaleString("en-US")} tok`}
            </Badge>
          ) : null}
        </div>
      </div>
    </header>
  );
}
