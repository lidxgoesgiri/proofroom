"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ensureCoreGsap, Flip, useGSAP } from "@/lib/motion/gsap";
import { MOTION } from "@/lib/motion/tokens";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import {
  ApiProblemError,
  createExport,
  isCheckpointProblem,
  loadRecordedDemo,
  runDemoDataRoom,
} from "@/lib/api/client";
import { formatFactName, formatPeriod, formatTimestamp, runNotice } from "@/lib/api/format";
import type { CheckpointProblem, Decision, Evidence, Problem } from "@/lib/api/types";
import {
  confirmNewRun,
  getEmptyDecisionsSnapshot,
  loadDecisions,
  loadRun,
  saveDecisions,
  saveExportResult,
  saveRun,
  subscribeRunStore,
} from "@/lib/store/run-store";
import { SiteNavbar } from "@/components/site-navbar";
import { FounderTickMark, TickmarkLegend } from "@/components/tickmarks";
import { Button } from "@/components/ui/button";
import { ConflictCard, type CardDraft } from "@/features/review/conflict-card";
import { ExportGate } from "@/features/review/export-gate";
import { FactsLedger } from "@/features/review/facts-ledger";
import { altArrowsTaken, reviewShortcut } from "@/features/review/shortcuts";
import { HonestWaitingPanel } from "@/features/workspace/waiting-panel";

const DEMO_FILES = ["deck.md", "cap_table.csv", "financial_model.csv", "updates/2026-09..11.md"];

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
  const [liveRunning, setLiveRunning] = useState(false); // "Run live" waits ~20 s on the model: show it honestly
  const [demoError, setDemoError] = useState<string | null>(null);
  const [gateProblem, setGateProblem] = useState<Problem | CheckpointProblem | null>(
    null,
  );
  // Cards whose decisions disagree: the open card's preview, plus the decisions the export gate rejected.
  const [previewClashIds, setPreviewClashIds] = useState<string[]>([]);
  const clashingIds = useMemo(
    () =>
      new Set([
        ...previewClashIds,
        ...(gateProblem && isCheckpointProblem(gateProblem)
          ? gateProblem.invalid_decisions.map((i) => i.conflict_id)
          : []),
      ]),
    [previewClashIds, gateProblem],
  );

  const listScopeRef = useRef<HTMLDivElement>(null);
  const inspectorCardRef = useRef<HTMLElement | null>(null);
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

  const activeConflict = useMemo(() => {
    if (filteredConflicts.length === 0) return null;
    if (selectedConflictId) {
      const match = filteredConflicts.find((c) => c.id === selectedConflictId);
      if (match) return match;
    }
    const firstOpen = filteredConflicts.find((c) => !decisions[c.id]);
    return firstOpen ?? filteredConflicts[0];
  }, [filteredConflicts, selectedConflictId, decisions]);

  const activeIndex = activeConflict
    ? filteredConflicts.findIndex((c) => c.id === activeConflict.id)
    : -1;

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

  // Subtle initial queue stagger (capped at first 8 rows)
  useGSAP(
    () => {
      if (reducedMotion || viewMode !== "decide" || !listScopeRef.current) return;
      const { gsap } = ensureCoreGsap();
      const rows = gsap.utils.toArray<HTMLElement>(
        "[data-conflict-card]",
        listScopeRef.current,
      );
      const firstEight = rows.slice(0, MOTION.stagger.maxItems);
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

  // Smooth GSAP Flip when a decided conflict slides to the bottom of the queue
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
  }, [orderedConflicts, reducedMotion]);

  const captureFlipState = useCallback(() => {
    if (reducedMotion || !listScopeRef.current) return;
    const { Flip } = ensureCoreGsap();
    const targets = listScopeRef.current.querySelectorAll("[data-conflict-card]");
    if (targets.length > 0) {
      flipStateRef.current = Flip.getState(targets);
    }
  }, [reducedMotion]);

  // Unsaved card input per conflict, so moving to another card and back keeps what was typed.
  const [drafts] = useState(() => new Map<string, CardDraft>());
  const activeId = activeConflict?.id;
  const handleDraftChange = useCallback(
    (d: CardDraft) => {
      if (activeId) drafts.set(activeId, d);
    },
    [drafts, activeId],
  );

  const decisionList = useMemo(() => Object.values(decisions), [decisions]);
  // Evidence the founder already typed in this run, newest first: offered as chips, never prefilled.
  const recentEvidence = useMemo(() => {
    const seen = new Set<string>();
    const out: Evidence[] = [];
    for (const d of [...decisionList].sort((a, b) => (b.decided_at ?? "").localeCompare(a.decided_at ?? ""))) {
      const ev = d.evidence;
      const key = ev ? `${ev.kind}|${ev.document.trim()}` : "";
      if (ev?.document.trim() && !seen.has(key)) {
        seen.add(key);
        out.push(ev);
      }
    }
    return out.slice(0, 3);
  }, [decisionList]);

  const handleDecide = useCallback(
    (decision: Decision) => {
      drafts.delete(decision.conflict_id); // the decision now holds what the draft held
      captureFlipState();
      setGateProblem(null);
      const next = { ...decisions, [decision.conflict_id]: decision };
      saveDecisions(next);

      if (run) {
        // Advance smoothly to the next open critical conflict, or next open conflict
        const nextOpenCritical = run.conflicts.find(
          (c) =>
            c.id !== decision.conflict_id &&
            c.severity === "critical" &&
            !next[c.id],
        );
        const nextOpenAny = run.conflicts.find(
          (c) => c.id !== decision.conflict_id && !next[c.id],
        );
        const target = nextOpenCritical ?? nextOpenAny;
        setSelectedConflictId(target ? target.id : decision.conflict_id);
        // Keyboard and screen-reader users land on the next card instead of the page body.
        window.setTimeout(() => inspectorCardRef.current?.focus({ preventScroll: true }), 60);
      }
    },
    [captureFlipState, decisions, drafts, run],
  );

  const focusConflict = useCallback(
    (targetId: string) => {
      setFilter("all");
      setViewMode("decide");
      setSelectedConflictId(targetId);
      window.setTimeout(() => {
        inspectorCardRef.current?.scrollIntoView({
          behavior: reducedMotion ? "auto" : "smooth",
          block: "center",
        });
        inspectorCardRef.current?.focus();
      }, 60);
    },
    [reducedMotion],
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
          if (targetId) focusConflict(targetId);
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
  }, [decisions, focusConflict, router, run]);

  // live=false opens the recorded run (instant, no quota); live=true reads the demo files with the model now.
  const handleLoadDemo = async (live: boolean) => {
    if (!confirmNewRun()) return;
    setDemoError(null);
    setGateProblem(null);
    setDemoLoading(true);
    setLiveRunning(live);
    try {
      const demoRun = live ? await runDemoDataRoom() : await loadRecordedDemo();
      saveRun(demoRun);
      setSelectedConflictId(demoRun.conflicts[0]?.id ?? null);
    } catch (err) {
      setDemoError(
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Could not reach the Proofroom API. Try again in a moment.",
      );
    } finally {
      setDemoLoading(false);
      setLiveRunning(false);
    }
  };

  const notice = run ? runNotice(run.usage) : null;

  const handleStepConflict = useCallback(
    (delta: -1 | 1) => {
      if (filteredConflicts.length === 0 || activeIndex < 0) return;
      const nextIdx =
        (activeIndex + delta + filteredConflicts.length) % filteredConflicts.length;
      setSelectedConflictId(filteredConflicts[nextIdx].id);
    },
    [filteredConflicts, activeIndex],
  );

  // Alt+←/→ moves between conflicts; Ctrl/⌘+Enter submits the open card, which still validates everything.
  useEffect(() => {
    if (!run || viewMode !== "decide") return;
    const onKey = (e: KeyboardEvent) => {
      const action = reviewShortcut(e, altArrowsTaken(e.target, navigator.platform || navigator.userAgent));
      if (!action) return;
      e.preventDefault();
      if (action === "decide") inspectorCardRef.current?.querySelector("form")?.requestSubmit();
      else handleStepConflict(action === "next" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run, viewMode, handleStepConflict]);

  return (
    <div className="flex flex-1 flex-col bg-sheet text-ink">
      <a href="#review-main" className="skip-link">
        Skip to review
      </a>

      <SiteNavbar
        context="review"
        runId={run?.run_id}
        usage={run?.usage}
        factCount={run?.facts.length}
      />

      <main id="review-main" className="flex-1 py-8 md:py-10">
        <div className="workpaper-container space-y-6">
          {!run ? (
            <section className="workpaper-sheet max-w-xl p-6 sm:p-8 space-y-4">
              <h1 className="font-editorial text-[36px] text-ink">
                No active data room run
              </h1>
              <p className="prose-measure text-[15.5px] text-graphite">
                Start with the fictional Brindille SAS demo data room, or upload your own
                cap table, financial model, deck, and investor updates.
              </p>
              {demoError ? (
                <p role="alert" className="text-[14px] font-medium text-redline">
                  Demo unavailable: {demoError}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-3 pt-1">
                <Button
                  variant="primary"
                  onClick={() => handleLoadDemo(false)}
                  disabled={demoLoading}
                >
                  {demoLoading ? "Loading demo…" : "Try the demo"}
                </Button>
                <Link
                  href="/workspace"
                  className="pr-pressable pr-hover-ink pr-hover-surface inline-flex min-h-[40px] items-center justify-center rounded-full border border-rule bg-paper px-5 py-2 text-[14px] font-medium text-ink no-underline"
                >
                  Open Workspace
                </Link>
              </div>
            </section>
          ) : (
            <>
              {/* Top Heading + View Switcher */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <h1 className="font-editorial text-[38px] text-ink sm:text-[46px]">
                    {viewMode === "check"
                      ? "Extracted facts and quotes"
                      : "Resolve contradicting numbers"}
                  </h1>
                  <p className="prose-measure text-[15px] text-graphite">
                    {viewMode === "check"
                      ? "Every fact read from your four files, normalized by code with verbatim quotes."
                      : "Nothing is preselected. Pick the verified value and attach the supporting document for each critical conflict."}
                  </p>
                  {run.usage.mode === "recorded" ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-[13px] text-graphite">
                      <span className="rounded-full border border-rule bg-paper px-3 py-1 font-mono text-[12px] tabular-nums">
                        Recorded run
                        {run.usage.recorded_at ? `, ${formatTimestamp(run.usage.recorded_at)}` : ""}
                        {run.usage.model ? `, ${run.usage.model}` : ""}
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleLoadDemo(true)}
                        disabled={demoLoading}
                      >
                        {demoLoading ? "Running live…" : "Run live"}
                      </Button>
                      <span className="text-[12.5px] text-muted">
                        Reads the demo files with the model now (uses free quota, about 20 s). Decisions reset.
                      </span>
                    </div>
                  ) : null}
                  {demoError ? (
                    <p role="alert" className="text-[13.5px] font-medium text-redline">
                      Live run unavailable: {demoError}
                    </p>
                  ) : null}
                  {notice ? (
                    <p
                      role="status"
                      data-testid="run-notice"
                      className="max-w-[70ch] rounded-[8px] border border-rule bg-sheet-raised px-3.5 py-2.5 text-[13.5px] text-ink"
                    >
                      {notice}
                    </p>
                  ) : null}
                </div>

                <div
                  role="group"
                  aria-label="Review view"
                  className="inline-flex rounded-full border border-rule bg-paper p-1"
                >
                  <button
                    type="button"
                    aria-pressed={viewMode === "decide"}
                    onClick={() => setViewMode("decide")}
                    className={`pr-pressable inline-flex min-h-[34px] items-center rounded-full px-4 text-[13px] font-medium tabular-nums cursor-pointer transition-colors ${
                      viewMode === "decide"
                        ? "bg-ink text-sheet"
                        : "text-graphite hover:text-ink"
                    }`}
                  >
                    Conflicts ({run.conflicts.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === "check"}
                    onClick={() => setViewMode("check")}
                    className={`pr-pressable inline-flex min-h-[34px] items-center rounded-full px-4 text-[13px] font-medium tabular-nums cursor-pointer transition-colors ${
                      viewMode === "check"
                        ? "bg-ink text-sheet"
                        : "text-graphite hover:text-ink"
                    }`}
                  >
                    Facts ({run.facts.length})
                  </button>
                </div>
              </div>

              {liveRunning ? <HonestWaitingPanel fileNames={DEMO_FILES} /> : null}

              {/* Full-Width Compact Export Gate Command Bar */}
              {liveRunning ? null : (
              <ExportGate
                criticalTotal={criticalConflicts.length}
                criticalLeft={criticalLeft}
                warningsTotal={warningConflicts.length}
                warningsDecided={warningsDecided}
                exporting={exporting}
                gateProblem={gateProblem}
                hasClashes={clashingIds.size > 0}
                onExport={handleExport}
                onSelectConflict={focusConflict}
              />
              )}

              {liveRunning ? null : viewMode === "check" ? (
                <FactsLedger facts={run.facts} />
              ) : run.conflicts.length === 0 ? (
                <section className="workpaper-sheet p-7 space-y-2">
                  <h2 className="font-display text-[22px] text-tick">
                    No contradictions found
                  </h2>
                  <p className="text-[15px] text-graphite">
                    All nine deterministic rules passed across the uploaded files. You
                    can export the verified fact sheet now.
                  </p>
                </section>
              ) : (
                /* Master-Detail Split-Pane Audit Workbench */
                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                  {/* Left Queue (4 cols): Filterable Sticky Conflict List */}
                  <aside className="workpaper-sheet overflow-hidden lg:sticky lg:top-[84px] lg:col-span-4">
                    <div className="border-b border-rule bg-sheet-raised/70 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <span className="font-mono text-[11.5px] text-muted">
                          Conflict queue
                        </span>
                        <span className="font-mono text-[11.5px] tabular-nums text-muted">
                          {filteredConflicts.length} shown
                        </span>
                      </div>

                      <div
                        role="group"
                        aria-label="Filter conflicts"
                        className="flex flex-wrap gap-1"
                      >
                        {(
                          [
                            { id: "all", label: `All ${run.conflicts.length}` },
                            { id: "critical", label: `Critical ${criticalConflicts.length}` },
                            { id: "warning", label: `Warn ${warningConflicts.length}` },
                            {
                              id: "open",
                              label: `Open ${run.conflicts.length - Object.keys(decisions).length}`,
                            },
                            {
                              id: "decided",
                              label: `Done ${Object.keys(decisions).length}`,
                            },
                          ] as const
                        ).map((tab) => {
                          const active = filter === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setFilter(tab.id)}
                              className={`pr-pressable min-h-[30px] whitespace-nowrap rounded-full border px-2 text-[11.5px] font-medium tabular-nums cursor-pointer ${
                                active
                                  ? "border-ink bg-ink text-sheet"
                                  : "border-rule bg-paper text-graphite hover:text-ink"
                              }`}
                            >
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {filteredConflicts.length === 0 ? (
                      <div className="p-5 space-y-3 text-center">
                        <p className="text-[13.5px] text-graphite">
                          No conflicts match this filter.
                        </p>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setFilter("all")}
                        >
                          Show all
                        </Button>
                      </div>
                    ) : (
                      <div
                        ref={listScopeRef}
                        className="max-h-[300px] divide-y divide-rule overflow-y-auto lg:max-h-[calc(100vh-250px)]"
                      >
                        {filteredConflicts.map((conflict) => {
                          const dec = decisions[conflict.id];
                          const isDecided = Boolean(dec);
                          const isDeferred = dec?.type === "defer";
                          const isSelected = activeConflict?.id === conflict.id;
                          const clashing = clashingIds.has(conflict.id);

                          return (
                            <button
                              key={conflict.id}
                              type="button"
                              data-conflict-card={conflict.id}
                              data-decided={isDecided ? "true" : "false"}
                              data-clash={clashing ? "true" : undefined}
                              aria-current={isSelected ? "true" : undefined}
                              onClick={() => setSelectedConflictId(conflict.id)}
                              className={`flex w-full items-start justify-between gap-2.5 border-l-2 px-4 py-3 text-left cursor-pointer transition-colors ${
                                isSelected
                                  ? "border-l-ink bg-sheet-raised"
                                  : "border-l-transparent bg-paper pr-hover-surface"
                              }`}
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2">
                                  {isDecided && !isDeferred ? (
                                    <FounderTickMark size={15} />
                                  ) : (
                                    <span
                                      aria-hidden="true"
                                      className={`h-2 w-2 shrink-0 rounded-full ${
                                        isDeferred
                                          ? "bg-muted"
                                          : conflict.severity === "critical"
                                            ? "bg-redline"
                                            : "bg-graphite"
                                      }`}
                                    />
                                  )}
                                  <span className="font-mono text-[11.5px] text-muted">
                                    {conflict.id}
                                  </span>
                                  <span className="truncate text-[13.5px] font-medium text-ink">
                                    {formatFactName(conflict.fact)}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 pl-4 font-mono text-[11px] text-muted">
                                  <span>{conflict.rule}</span>
                                  <span>·</span>
                                  <span className="tabular-nums">
                                    {formatPeriod(conflict.as_of)}
                                  </span>
                                </div>
                              </div>

                              <span
                                className={`mt-0.5 shrink-0 font-mono text-[11px] ${
                                  clashing
                                    ? "font-semibold text-redline"
                                    : isDecided && !isDeferred
                                      ? "text-tick"
                                      : conflict.severity === "critical"
                                        ? "text-redline"
                                        : "text-muted"
                                }`}
                              >
                                {clashing
                                  ? "Clash"
                                  : isDecided
                                    ? isDeferred
                                      ? "Deferred"
                                      : "Done"
                                    : conflict.severity === "critical"
                                      ? "Critical"
                                      : "Warn"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </aside>

                  {/* Right Inspector Stage (8 cols): Active Conflict Detail + Audit Reference */}
                  <div className="space-y-5 lg:col-span-8">
                    {activeConflict ? (
                      <>
                        {/* Inspector Navigation Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[12px] tabular-nums text-muted">
                            Inspecting {activeIndex + 1} of {filteredConflicts.length}
                            <span className="hidden md:inline">
                              {" "}· Alt+← / Alt+→ to move · Ctrl+Enter or ⌘+Enter to decide
                            </span>
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleStepConflict(-1)}
                              disabled={filteredConflicts.length <= 1}
                              aria-keyshortcuts="Alt+ArrowLeft"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Previous</span>
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleStepConflict(1)}
                              disabled={filteredConflicts.length <= 1}
                              aria-keyshortcuts="Alt+ArrowRight"
                            >
                              <span>Next</span>
                              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>

                        <ConflictCard
                          key={activeConflict.id}
                          draft={drafts.get(activeConflict.id)}
                          onDraftChange={handleDraftChange}
                          recentEvidence={recentEvidence}
                          allDecisions={decisionList}
                          onClashesChange={setPreviewClashIds}
                          mode="inspector"
                          run={run}
                          conflict={activeConflict}
                          decision={decisions[activeConflict.id]}
                          isOpen
                          onToggleOpen={() => {}}
                          onDecide={handleDecide}
                          serverMessages={
                            gateProblem && isCheckpointProblem(gateProblem)
                              ? gateProblem.invalid_decisions.find(
                                  (i) => i.conflict_id === activeConflict.id,
                                )?.messages
                              : undefined
                          }
                          cardRef={(el) => {
                            inspectorCardRef.current = el;
                          }}
                        />
                      </>
                    ) : null}

                    {/* Reference Footer: Legend & Not Checked side-by-side */}
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                      <TickmarkLegend compact />
                      <aside className="workpaper-sheet p-4 text-[13px] text-graphite space-y-2">
                        <h2 className="font-display text-[16px] text-ink">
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
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
