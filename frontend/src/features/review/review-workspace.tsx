"use client";

import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ensureCoreGsap, Flip, useGSAP } from "@/lib/motion/gsap";
import { MOTION } from "@/lib/motion/tokens";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import {
  ApiProblemError,
  createExport,
  isCheckpointProblem,
  runDemoDataRoom,
} from "@/lib/api/client";
import type { CheckpointProblem, Decision, Problem } from "@/lib/api/types";
import {
  getEmptyDecisionsSnapshot,
  loadDecisions,
  loadRun,
  saveDecisions,
  saveExportResult,
  saveRun,
  subscribeRunStore,
} from "@/lib/store/run-store";
import { AppHeader, type AppStep } from "@/components/app-header";
import { TickmarkLegend } from "@/components/tickmarks";
import { Button } from "@/components/ui/button";
import { ConflictCard } from "@/features/review/conflict-card";
import { ExportGate } from "@/features/review/export-gate";
import { FactsLedger } from "@/features/review/facts-ledger";

type FilterTab = "all" | "critical" | "warning" | "open" | "decided";

export function ReviewWorkspace() {
  const router = useRouter();
  const { reducedMotion } = useMotionMode();

  const run = useSyncExternalStore(subscribeRunStore, loadRun, () => null);
  const decisions = useSyncExternalStore(
    subscribeRunStore,
    loadDecisions,
    getEmptyDecisionsSnapshot,
  );
  const [selectedConflictId, setSelectedConflictId] = useState<string | null | undefined>(
    undefined,
  );
  const [filter, setFilter] = useState<FilterTab>("all");
  const [viewMode, setViewMode] = useState<"decide" | "check">("decide");
  const [exporting, setExporting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [gateProblem, setGateProblem] = useState<Problem | CheckpointProblem | null>(
    null,
  );

  const openConflictId = useMemo(() => {
    if (selectedConflictId !== undefined) return selectedConflictId;
    if (!run || run.conflicts.length === 0) return null;
    const firstOpen = run.conflicts.find((c) => !decisions[c.id]);
    return firstOpen?.id ?? run.conflicts[0].id;
  }, [selectedConflictId, run, decisions]);

  const listScopeRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const flipStateRef = useRef<Flip.FlipState | null>(null);

  // Sort: undecided first (critical before warning), then decided rows below
  const orderedConflicts = useMemo(() => {
    if (!run) return [];
    const list = [...run.conflicts];
    list.sort((a, b) => {
      const aDec = Boolean(decisions[a.id]);
      const bDec = Boolean(decisions[b.id]);
      if (aDec !== bDec) return aDec ? 1 : -1;
      if (a.severity !== b.severity) return a.severity === "critical" ? -1 : 1;
      return a.id.localeCompare(b.id);
    });
    return list;
  }, [run, decisions]);

  const filteredConflicts = useMemo(() => {
    return orderedConflicts.filter((c) => {
      const dec = Boolean(decisions[c.id]);
      if (filter === "critical") return c.severity === "critical";
      if (filter === "warning") return c.severity === "warning";
      if (filter === "open") return !dec;
      if (filter === "decided") return dec;
      return true;
    });
  }, [orderedConflicts, decisions, filter]);

  const criticalConflicts = useMemo(
    () => (run ? run.conflicts.filter((c) => c.severity === "critical") : []),
    [run],
  );
  const warningConflicts = useMemo(
    () => (run ? run.conflicts.filter((c) => c.severity === "warning") : []),
    [run],
  );

  const criticalLeft = useMemo(
    () =>
      criticalConflicts.filter((c) => {
        const d = decisions[c.id];
        return !d || !d.evidence?.document?.trim();
      }).length,
    [criticalConflicts, decisions],
  );

  const warningsDecided = useMemo(
    () => warningConflicts.filter((c) => Boolean(decisions[c.id])).length,
    [warningConflicts, decisions],
  );

  // Stagger first 8 conflict cards on initial render; items 9+ appear immediately
  useGSAP(
    () => {
      if (reducedMotion || viewMode !== "decide" || !listScopeRef.current) return;
      const { gsap } = ensureCoreGsap();
      const cards = gsap.utils.toArray<HTMLElement>(
        "[data-conflict-card]",
        listScopeRef.current,
      );
      const firstEight = cards.slice(0, MOTION.stagger.maxItems);
      if (firstEight.length === 0) return;

      gsap.from(firstEight, {
        opacity: 0,
        y: MOTION.shift.screen,
        duration: MOTION.dur.ui,
        stagger: MOTION.stagger.list,
        ease: MOTION.ease.gsapOut,
        clearProps: "transform,opacity",
      });
    },
    { scope: listScopeRef, dependencies: [run?.run_id, viewMode, reducedMotion] },
  );

  // Apply GSAP Flip when card expands/collapses or list reorders after a decision
  useLayoutEffect(() => {
    if (!flipStateRef.current) return;
    const state = flipStateRef.current;
    flipStateRef.current = null;
    if (reducedMotion) return;

    const { Flip } = ensureCoreGsap();
    Flip.from(state, {
      duration: MOTION.dur.panel,
      ease: MOTION.ease.gsapInOut,
      prune: true,
      nested: true,
      onComplete: () => {
        if (listScopeRef.current) {
          const { gsap } = ensureCoreGsap();
          gsap.set(listScopeRef.current.querySelectorAll("[data-conflict-card]"), {
            clearProps: "transform",
          });
        }
      },
    });
  }, [orderedConflicts, openConflictId, reducedMotion]);

  const captureFlipState = useCallback(() => {
    if (reducedMotion || !listScopeRef.current) return;
    const { Flip } = ensureCoreGsap();
    const targets = listScopeRef.current.querySelectorAll("[data-conflict-card]");
    if (targets.length > 0) {
      flipStateRef.current = Flip.getState(targets);
    }
  }, [reducedMotion]);

  const handleToggleCard = useCallback(
    (id: string) => {
      captureFlipState();
      setSelectedConflictId((prev) => {
        const current = prev === undefined ? openConflictId : prev;
        return current === id ? null : id;
      });
    },
    [captureFlipState, openConflictId],
  );

  const handleDecide = useCallback(
    (decision: Decision) => {
      captureFlipState();
      setGateProblem(null);
      const next = { ...decisions, [decision.conflict_id]: decision };
      saveDecisions(next);
      if (run) {
        const nextOpen = run.conflicts.find(
          (c) => c.id !== decision.conflict_id && !next[c.id],
        );
        setSelectedConflictId(nextOpen ? nextOpen.id : null);
      } else {
        setSelectedConflictId(null);
      }
    },
    [captureFlipState, decisions, run],
  );

  const handleExport = useCallback(async () => {
    if (!run) return;
    setGateProblem(null);
    setExporting(true);
    try {
      const result = await createExport(run, Object.values(decisions));
      saveExportResult(result);
      router.push("/report?exported=1");
    } catch (err) {
      if (err instanceof ApiProblemError) {
        setGateProblem(err.problem);
        // On 422, focus first undecided or missing-evidence critical conflict (UI-07)
        if (isCheckpointProblem(err.problem)) {
          const targetId =
            err.problem.undecided_critical[0] ??
            err.problem.missing_evidence[0] ??
            err.problem.invalid_decisions[0]?.conflict_id;
          if (targetId) {
            setFilter("all");
            setViewMode("decide");
            setSelectedConflictId(targetId);
            window.setTimeout(() => {
              const el = cardRefs.current[targetId];
              el?.scrollIntoView({
                behavior: reducedMotion ? "auto" : "smooth",
                block: "center",
              });
              el?.focus();
            }, 60);
          }
        }
      } else {
        setGateProblem({
          type: "about:blank",
          title: "Export failed",
          status: 503,
          detail: "Could not reach the backend API. Check your connection and try again.",
        });
      }
    } finally {
      setExporting(false);
    }
  }, [decisions, reducedMotion, router, run]);

  const handleLoadDemo = async () => {
    setDemoLoading(true);
    try {
      const demoRun = await runDemoDataRoom();
      saveRun(demoRun);
      setSelectedConflictId(demoRun.conflicts[0]?.id ?? null);
    } finally {
      setDemoLoading(false);
    }
  };

  const handleHeaderStep = (step: AppStep) => {
    if (step === "check") setViewMode("check");
    if (step === "decide") setViewMode("decide");
  };

  return (
    <div className="flex flex-1 flex-col bg-sheet text-ink">
      <a href="#review-main" className="skip-link">
        Skip to review
      </a>

      <AppHeader
        activeStep={viewMode}
        runId={run?.run_id}
        usage={run?.usage}
        factCount={run?.facts.length}
        onStepSelect={run ? handleHeaderStep : undefined}
      />

      <main id="review-main" className="flex-1 py-8 md:py-10">
        <div className="workpaper-container">
          {!run ? (
            <section className="workpaper-sheet max-w-xl p-6 sm:p-8 space-y-4">
              <h1 className="font-display text-[31px] font-bold text-ink">
                No active data room run
              </h1>
              <p className="prose-measure text-[16px] text-graphite">
                Start with the fictional Brindille SAS demo data room, or upload your own
                cap table, financial model, deck, and investor updates.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Button
                  variant="primary"
                  onClick={handleLoadDemo}
                  disabled={demoLoading}
                >
                  {demoLoading ? "Loading demo…" : "Try the demo"}
                </Button>
                <Link
                  href="/#start"
                  className="pr-pressable pr-hover-ink inline-flex min-h-[44px] items-center justify-center rounded-[5px] border border-field bg-paper px-5 py-2.5 text-[16px] font-medium text-ink no-underline"
                >
                  Upload your files
                </Link>
              </div>
            </section>
          ) : (
            <div className="workpaper-grid items-start">
              {/* Columns 1–8: Conflict Checkpoint Cards or Facts Ledger */}
              <div className="workpaper-main space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1">
                    <h1 className="font-display text-[31px] font-bold text-ink sm:text-[39px]">
                      {viewMode === "check"
                        ? "Extracted facts and quotes"
                        : "Resolve contradicting numbers"}
                    </h1>
                    <p className="prose-measure text-[15px] text-graphite">
                      {viewMode === "check"
                        ? "Every fact read from your four files, normalized by code with verbatim quotes."
                        : "Nothing is preselected. Pick the verified value and attach the supporting document for each critical conflict."}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      variant={viewMode === "decide" ? "primary" : "secondary"}
                      size="sm"
                      onClick={() => setViewMode("decide")}
                    >
                      Conflicts ({run.conflicts.length})
                    </Button>
                    <Button
                      variant={viewMode === "check" ? "primary" : "secondary"}
                      size="sm"
                      onClick={() => setViewMode("check")}
                    >
                      Facts ({run.facts.length})
                    </Button>
                  </div>
                </div>

                {viewMode === "check" ? (
                  <FactsLedger facts={run.facts} />
                ) : (
                  <>
                    {/* Filter controls */}
                    <div
                      role="tablist"
                      aria-label="Filter conflicts"
                      className="flex flex-wrap gap-2"
                    >
                      {(
                        [
                          { id: "all", label: `All (${run.conflicts.length})` },
                          { id: "critical", label: `Critical (${criticalConflicts.length})` },
                          { id: "warning", label: `Warnings (${warningConflicts.length})` },
                          {
                            id: "open",
                            label: `Open (${run.conflicts.length - Object.keys(decisions).length})`,
                          },
                          {
                            id: "decided",
                            label: `Decided (${Object.keys(decisions).length})`,
                          },
                        ] as const
                      ).map((tab) => {
                        const active = filter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setFilter(tab.id)}
                            className={`pr-pressable min-h-[40px] rounded-[5px] border px-3.5 text-[14px] font-medium tabular-nums cursor-pointer ${
                              active
                                ? "border-ink bg-ink text-paper"
                                : "border-field bg-paper text-ink pr-hover-ink"
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    {run.conflicts.length === 0 ? (
                      <section className="workpaper-sheet p-6 space-y-2">
                        <h2 className="font-display text-[25px] font-bold text-tick">
                          No contradictions found
                        </h2>
                        <p className="text-[15px] text-graphite">
                          All nine deterministic rules passed across the uploaded files. You
                          can export the verified fact sheet now.
                        </p>
                      </section>
                    ) : filteredConflicts.length === 0 ? (
                      <section className="workpaper-sheet p-6 space-y-3">
                        <p className="text-[15px] text-graphite">
                          No conflicts match the current filter.
                        </p>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setFilter("all")}
                        >
                          Show all conflicts
                        </Button>
                      </section>
                    ) : (
                      <div ref={listScopeRef} className="space-y-3">
                        {filteredConflicts.map((conflict) => (
                          <ConflictCard
                            key={conflict.id}
                            run={run}
                            conflict={conflict}
                            decision={decisions[conflict.id]}
                            isOpen={openConflictId === conflict.id}
                            onToggleOpen={() => handleToggleCard(conflict.id)}
                            onDecide={handleDecide}
                            cardRef={(el) => {
                              cardRefs.current[conflict.id] = el;
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Columns 9–12: Sticky Export Gate + Legend + Not Checked */}
              <div className="workpaper-margin space-y-5 md:sticky md:top-20">
                <ExportGate
                  criticalTotal={criticalConflicts.length}
                  criticalLeft={criticalLeft}
                  warningsTotal={warningConflicts.length}
                  warningsDecided={warningsDecided}
                  exporting={exporting}
                  gateProblem={gateProblem}
                  onExport={handleExport}
                />

                <TickmarkLegend compact />

                <aside className="rounded-md border border-rule bg-paper p-3.5 text-[13px] text-graphite space-y-2">
                  <h2 className="font-display text-[16px] font-semibold text-ink">
                    Not checked
                  </h2>
                  <ul className="list-disc space-y-1 pl-4">
                    {run.not_checked.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </aside>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
