"use client";

import { useEffect, useId, useRef, useState } from "react";
import { loadLandingGsap } from "@/lib/motion/landing-gsap";
import { useLandingScroll } from "@/lib/motion/lenis";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { nextTabIndex } from "@/lib/tablist";
import {
  ConflictInequalityMark,
  ExportGateLock,
  FounderTickMark,
  QuoteVerifiedMark,
  SourceBadge,
  type SourceCode,
} from "@/components/tickmarks";
import { AuditNotation } from "@/components/ui/audit-notation";
import { Badge } from "@/components/ui/badge";
import { KineticText, type KineticSegment } from "@/components/ui/kinetic-text";

interface ScrubCase {
  id: string;
  tabLabel: string;
  traceId: string;
  sourceCode: SourceCode;
  sourceLabel: string;
  quoteTokens: Array<{ text: string; highlightOrder?: 1 | 2 }>;
  quotesTotal: number;
  rule: string;
  varianceTarget: number;
  varianceSuffix: string;
  toleranceLabel: string;
  connectorDelta: string;
  deckLabel: string;
  deckValue: string;
  pythonLabel: string;
  pythonValue: string;
  evidence: string;
  fixTarget: string;
}

const SCRUB_CASES: ScrubCase[] = [
  {
    id: "arr",
    tabLabel: "ARR vs MRR",
    traceId: "audit-trace · C-06 · ARR_VS_MRR",
    sourceCode: "A",
    sourceLabel: "deck.md · Slide 3",
    // Verbatim line from backend/app/demo/data/deck.md (Slide 3).
    quoteTokens: [
      { text: "“€42k MRR", highlightOrder: 1 },
      { text: "·" },
      { text: "€380k ARR”", highlightOrder: 2 },
    ],
    quotesTotal: 43, // the recorded demo run verified 43 of 43 candidate quotes
    rule: "ARR_VS_MRR",
    varianceTarget: 24.6,
    varianceSuffix: "%",
    toleranceLabel: "> 5% tolerance",
    connectorDelta: "≠ −€124k",
    deckLabel: "deck.md (Slide 3)",
    deckValue: "€380,000",
    pythonLabel: "12 × €42,000 MRR",
    pythonValue: "€504,000",
    evidence: "Stripe billing ledger, Oct 2026",
    fixTarget: "deck.md (Slide 3)",
  },
  {
    id: "runway",
    tabLabel: "Runway",
    traceId: "audit-trace · C-07 · RUNWAY",
    sourceCode: "A",
    sourceLabel: "deck.md · Slide 6",
    // Verbatim line from backend/app/demo/data/deck.md (Slide 6).
    quoteTokens: [
      { text: "“Runway:" },
      { text: "14 months”", highlightOrder: 1 },
    ],
    quotesTotal: 43, // the recorded demo run verified 43 of 43 candidate quotes
    rule: "RUNWAY",
    varianceTarget: 3.1,
    varianceSuffix: " mo",
    toleranceLabel: "> 1.0 mo tolerance",
    connectorDelta: "≠ +3.1 mo",
    deckLabel: "deck.md (Slide 6)",
    deckValue: "14.0 mo",
    pythonLabel: "€653k ÷ €60k burn",
    pythonValue: "10.9 mo",
    evidence: "Qonto bank statement, Oct 2026",
    fixTarget: "deck.md (Slide 6)",
  },
  {
    id: "pool",
    tabLabel: "Option pool",
    traceId: "audit-trace · C-09 · OPTION_POOL",
    sourceCode: "A",
    sourceLabel: "deck.md · Slide 7",
    // Verbatim line from backend/app/demo/data/deck.md (Slide 7).
    quoteTokens: [
      { text: "“12% option pool", highlightOrder: 1 },
      { text: "(BSPCE)”" },
    ],
    quotesTotal: 43, // the recorded demo run verified 43 of 43 candidate quotes
    rule: "OPTION_POOL",
    varianceTarget: 2.0,
    varianceSuffix: " pts",
    toleranceLabel: "> 0.5 pt tolerance",
    connectorDelta: "≠ +2.0 pts",
    deckLabel: "deck.md (Slide 7)",
    deckValue: "12.0%",
    pythonLabel: "1.2M ÷ 12.0M shares",
    pythonValue: "10.0%",
    evidence: "Board resolution BSPCE, 2026",
    fixTarget: "deck.md (Slide 7)",
  },
];

const CHAPTERS = [
  {
    index: 0,
    code: "01",
    role: "AI reads",
    title: "Extract prose figures with verbatim quotes",
    detail:
      "Reads the deck and update lines that hold a figure. Each quote must appear in its source line and its number in the quote; code converts the value.",
    progressTarget: 0.16,
  },
  {
    index: 1,
    code: "02",
    role: "Code checks",
    title: "Reconcile nine deterministic rules in Python",
    detail:
      "CSVs stay in Python code. Derived metrics like 12 × MRR and runway are recomputed and compared to stated claims.",
    progressTarget: 0.5,
  },
  {
    index: 2,
    code: "03",
    role: "You decide",
    title: "Resolve with primary evidence to unlock export",
    detail:
      "Nothing is preselected. Pick the verified figure, attach primary evidence, and the server-side export gate unlocks at 0.",
    progressTarget: 0.92,
  },
] as const;

const SCRUB_HEADING_SEGMENTS: KineticSegment[] = [
  { text: "From raw files to a" },
  {
    text: "verified fact sheet",
    notation: {
      type: "underline",
      tone: "tick",
      strokeWidth: 2,
      padding: [1, 3],
      duration: 620,
    },
  },
];

/** The variance readout: no figure is claimed before the check has run. */
export function varianceReadout(
  fraction: number,
  c: { varianceTarget: number; varianceSuffix: string; toleranceLabel: string },
): string {
  if (fraction === 0) return `Awaiting check (${c.toleranceLabel})`;
  return `${(c.varianceTarget * fraction).toFixed(1)}${c.varianceSuffix} variance (${c.toleranceLabel})`;
}

/**
 * Interactive pinned scroll-scrubbed walkthrough on desktop (`>= 1024px`).
 * Combines GSAP ScrollTrigger scrub physics, word-by-word progressive quote illumination,
 * live rolling variance counters, draggable timeline scrub control, scenario switching,
 * and hand-drawn Rough Notation audit marks.
 */
export function AuditScrubSection() {
  const { reducedMotion } = useMotionMode();
  const { scrollTo } = useLandingScroll();

  const sectionRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const railFillRef = useRef<HTMLDivElement>(null);
  const stepTwoCardRef = useRef<HTMLDivElement>(null);
  const stepThreeCardRef = useRef<HTMLDivElement>(null);
  const varianceBarRef = useRef<HTMLDivElement>(null);
  const connectorPathRef = useRef<SVGPathElement>(null);
  const triggerRef = useRef<import("gsap/ScrollTrigger").ScrollTrigger | null>(null);

  const [caseId, setCaseId] = useState<string>("arr");
  const [scrubProgress, setScrubProgress] = useState<number>(0);
  const [manualProgress, setManualProgress] = useState<number | null>(null);
  const [isPinnedDesktop, setIsPinnedDesktop] = useState(false);

  const activeCase = SCRUB_CASES.find((c) => c.id === caseId) ?? SCRUB_CASES[0];
  const tabsId = useId();
  const tabId = (id: string) => `${tabsId}-tab-${id}`;

  useEffect(() => {
    if (reducedMotion || typeof window === "undefined") {
      return;
    }

    let cancelled = false;
    let mm: ReturnType<typeof import("gsap").default.matchMedia> | null = null;

    void (async () => {
      const { gsap, ScrollTrigger } = await loadLandingGsap();
      if (cancelled || !sectionRef.current || !pinRef.current) return;

      mm = gsap.matchMedia();

      mm.add("(min-width: 1024px)", () => {
        setIsPinnedDesktop(true);

        const connector = connectorPathRef.current;
        let pathLen = 140;
        if (connector) {
          pathLen = connector.getTotalLength();
          gsap.set(connector, {
            strokeDasharray: pathLen,
            strokeDashoffset: pathLen,
          });
        }

        gsap.set(railFillRef.current, { scaleY: 0, transformOrigin: "top center" });
        gsap.set(stepTwoCardRef.current, { opacity: 0.22, y: 24, scale: 0.975 });
        gsap.set(stepThreeCardRef.current, { opacity: 0.16, y: 26, scale: 0.975 });
        gsap.set(varianceBarRef.current, { scaleX: 0, transformOrigin: "left center" });

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: pinRef.current,
            start: "top 72px",
            end: "+=1650",
            pin: true,
            scrub: 0.65,
            anticipatePin: 1,
            refreshPriority: 10,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              // Quantize to 2% steps for silky 60fps live readouts & word illumination
              const q = Math.round(self.progress * 50) / 50;
              setScrubProgress((prev) => (prev === q ? prev : q));
            },
          },
        });

        triggerRef.current = tl.scrollTrigger ?? null;

        // Continuous rail track
        tl.to(railFillRef.current, { scaleY: 1, duration: 1 }, 0);

        // Phase 2 (0.18 -> 0.35): Python reconciliation panel rises + connector & variance bar draw
        tl.to(stepTwoCardRef.current, { opacity: 1, y: 0, scale: 1, duration: 0.16 }, 0.18);
        if (connector) {
          tl.to(connector, { strokeDashoffset: 0, duration: 0.18 }, 0.22);
        }
        tl.to(varianceBarRef.current, { scaleX: 1, duration: 0.18 }, 0.24);

        // Phase 3 (0.50 -> 0.66): Founder decision card rises to full opacity right as Stage 2 activates
        tl.to(stepThreeCardRef.current, { opacity: 1, y: 0, scale: 1, duration: 0.16 }, 0.5);

        // Recalculate downstream ScrollTriggers (Bento, Rules, CTA, Footer) after pin spacer mounts
        window.requestAnimationFrame(() => ScrollTrigger.refresh());

        return () => {
          triggerRef.current = null;
          setIsPinnedDesktop(false);
        };
      });

      mm.add("(max-width: 1023px)", () => {
        setIsPinnedDesktop(false);
        triggerRef.current = null;
      });
    })();

    return () => {
      cancelled = true;
      mm?.revert();
      triggerRef.current = null;
    };
  }, [reducedMotion]);

  const progress =
    isPinnedDesktop && !reducedMotion
      ? scrubProgress
      : (manualProgress ?? (reducedMotion ? 1 : 0.25));

  const effectiveStage = progress >= 0.66 ? 2 : progress >= 0.33 ? 1 : 0;
  const isCheckActive = effectiveStage >= 1;
  const isDecideActive = effectiveStage >= 2;

  // Progressive left-to-right word illumination during Phase 1 (0.00 -> 0.28)
  const quoteScanFraction = reducedMotion ? 1 : Math.min(1, Math.max(0.18, progress / 0.28));
  const litQuoteCount = Math.ceil(quoteScanFraction * activeCase.quoteTokens.length);
  const firstHighlightOn = reducedMotion || progress >= 0.12;
  const secondHighlightOn = reducedMotion || progress >= 0.2;
  // Counters roll only while the pinned timeline scrolls; a static layout must not rest on a half-counted figure.
  const finalReadouts = reducedMotion || !isPinnedDesktop;
  const quotesCheckedLive = finalReadouts
    ? activeCase.quotesTotal
    : Math.round(Math.min(1, progress / 0.28) * activeCase.quotesTotal);

  // Live rolling variance counter during Phase 2 (0.20 -> 0.44)
  const varianceFraction = finalReadouts
    ? 1
    : Math.min(1, Math.max(0, (progress - 0.2) / 0.22));

  // immediate for the slider: a held arrow key must not queue behind a 0.9 s glide.
  const jumpToProgress = (targetProgress: number, immediate = false) => {
    const clamped = Math.min(1, Math.max(0, targetProgress));
    const st = triggerRef.current;
    if (st && isPinnedDesktop && !reducedMotion) {
      const targetY = st.start + (st.end - st.start) * clamped;
      scrollTo(targetY, { immediate });
      return;
    }
    setManualProgress(clamped);
  };

  return (
    <section
      ref={sectionRef}
      id="how-it-works"
      aria-labelledby="scrub-heading"
      data-testid="audit-scrub-section"
      data-scrub-stage={effectiveStage}
      className="border-b border-rule bg-sheet"
    >
      <div
        ref={pinRef}
        className="workpaper-container py-16 md:py-20 lg:flex lg:min-h-[calc(100svh-4.5rem)] lg:items-center lg:py-8"
      >
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left 5 cols: Scroll-scrubbed word-by-word heading + vertical chapter rail */}
          <div className="space-y-5 lg:col-span-5">
            <div className="space-y-2.5">
              <p className="font-mono text-[12px] text-muted">
                {isPinnedDesktop && !reducedMotion
                  ? "Scroll-scrubbed walkthrough"
                  : "Interactive reconciliation walkthrough"}
              </p>

              <KineticText
                id="scrub-heading"
                as="h2"
                mode="scroll-scrub"
                segments={SCRUB_HEADING_SEGMENTS}
                className="font-editorial text-[36px] text-ink sm:text-[44px]"
              />

              <p className="text-[14.5px] leading-[1.6] text-graphite">
                Scroll or drag the timeline to watch words illuminate, Python formulas compute,
                and hand-drawn audit marks resolve a real contradiction.
              </p>
            </div>

            {/* Vertical scrubbed progress track + clickable chapters */}
            <div className="relative pl-6">
              <div
                aria-hidden="true"
                className="absolute top-2 bottom-2 left-1.5 w-[2px] overflow-hidden rounded-full bg-rule"
              >
                <div
                  ref={railFillRef}
                  className="h-full w-full bg-tick will-change-transform"
                  style={
                    !isPinnedDesktop || reducedMotion
                      ? {
                          transform: `scaleY(${Math.max(0.08, progress)})`,
                          transformOrigin: "top center",
                        }
                      : undefined
                  }
                />
              </div>

              <div className="space-y-2">
                {CHAPTERS.map((chapter) => {
                  const isCurrent = effectiveStage === chapter.index;
                  const isPast = effectiveStage > chapter.index;
                  return (
                    <button
                      key={chapter.code}
                      type="button"
                      onClick={() => jumpToProgress(chapter.progressTarget)}
                      aria-current={isCurrent ? "step" : undefined}
                      className={`pr-pressable relative flex w-full flex-col gap-1 rounded-[12px] border p-3 text-left cursor-pointer transition-all duration-200 ${
                        isCurrent
                          ? "border-rule-strong bg-paper opacity-100"
                          : "border-transparent bg-transparent pr-hover-surface opacity-55 hover:opacity-95"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute top-4 -left-[22px] h-2.5 w-2.5 rounded-full border transition-colors ${
                          isCurrent || isPast
                            ? "border-tick bg-tick"
                            : "border-rule-strong bg-sheet"
                        }`}
                      />
                      <div className="flex items-center justify-between font-mono text-[11.5px]">
                        <span className={isCurrent ? "text-tick" : "text-muted"}>
                          {chapter.code} / {chapter.role}
                        </span>
                        {isPast ? (
                          <span className="text-[10.5px] text-tick">Done</span>
                        ) : null}
                      </div>
                      <p className="font-display text-[15px] text-ink">{chapter.title}</p>
                      <p className="text-[12.5px] leading-[1.45] text-graphite">
                        {chapter.detail}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 7 cols: Live Scrubbed Workpaper Stage with Scenario Switcher & Scrub Slider */}
          <div className="lg:col-span-7">
            <div className="app-window-frame">
              {/* Stage Header: Scenario Switcher + Interactive Scrub Slider */}
              <div className="border-b border-rule bg-sheet-raised px-5 py-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5" role="tablist" aria-label="Audit trace cases">
                    {SCRUB_CASES.map((item, index) => {
                      const selected = item.id === activeCase.id;
                      return (
                        <button
                          key={item.id}
                          id={tabId(item.id)}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          aria-controls={`${tabsId}-panel`}
                          tabIndex={selected ? 0 : -1}
                          onClick={() => setCaseId(item.id)}
                          onKeyDown={(e) => {
                            const next = nextTabIndex(e.key, index, SCRUB_CASES.length);
                            if (next === null) return;
                            e.preventDefault();
                            setCaseId(SCRUB_CASES[next].id);
                            document.getElementById(tabId(SCRUB_CASES[next].id))?.focus();
                          }}
                          className={`pr-pressable rounded-full border px-3 py-1 text-[12px] font-medium cursor-pointer transition-colors ${
                            selected
                              ? "border-ink bg-ink text-sheet"
                              : "border-rule bg-paper text-graphite hover:text-ink"
                          }`}
                        >
                          {item.tabLabel}
                        </button>
                      );
                    })}
                  </div>

                  <Badge tone={isDecideActive ? "tick" : isCheckActive ? "redline" : "neutral"}>
                    {isDecideActive
                      ? "03 · Verified"
                      : isCheckActive
                        ? "02 · Discrepancy flagged"
                        : "01 · Verbatim read"}
                  </Badge>
                </div>

                {/* Direct-manipulation Scrub Timeline Bar */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-mono text-[11px] text-muted whitespace-nowrap">
                    {activeCase.traceId}
                  </span>
                  <div className="relative flex min-w-[160px] flex-1 items-center">
                    {/* 32px touch target; the visible track stays 6px via the content-box background. */}
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={2}
                      value={Math.round(progress * 100)}
                      onChange={(e) => jumpToProgress(Number(e.target.value) / 100, true)}
                      aria-label="Scrub audit reconciliation timeline"
                      data-testid="audit-scrub-slider"
                      className="h-8 w-full cursor-pointer appearance-none rounded-full bg-rule bg-clip-content py-[13px] accent-tick"
                    />
                  </div>
                  <span className="w-10 text-right font-mono text-[11px] tabular-nums text-ink">
                    {Math.round(progress * 100)}%
                  </span>
                </div>
              </div>

              {/* Three Synchronized Audit Layers (stable DOM refs for ScrollTrigger across scenario switches) */}
              <div
                id={`${tabsId}-panel`}
                role="tabpanel"
                aria-labelledby={tabId(activeCase.id)}
                tabIndex={0}
                className="space-y-3.5 bg-paper p-5 sm:p-6"
              >
                {/* Layer 1: Word-by-Word Scrubbed Verbatim Quote + Sequential Rough Notation Highlights */}
                <div className="rounded-[12px] border border-rule bg-sheet p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="inline-flex items-center gap-2 font-mono text-ink">
                      <SourceBadge code={activeCase.sourceCode} />
                      <span>{activeCase.sourceLabel}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11.5px] tabular-nums text-tick">
                      <QuoteVerifiedMark className="text-tick" />
                      <span>
                        {quotesCheckedLive} / {activeCase.quotesTotal} run quotes verified
                      </span>
                    </span>
                  </div>

                  <p className="text-[14px] leading-[1.75] text-graphite">
                    {activeCase.quoteTokens.map((tok, idx) => {
                      const isLit = idx < litQuoteCount;
                      const space = idx < activeCase.quoteTokens.length - 1 ? " " : "";

                      if (tok.highlightOrder === 1) {
                        return (
                          <span key={idx}>
                            <AuditNotation
                              type="highlight"
                              tone="highlight"
                              show={firstHighlightOn}
                              padding={[1, 3]}
                              duration={480}
                              className={`font-mono font-medium transition-opacity duration-200 ${
                                isLit ? "opacity-100 text-ink" : "opacity-25 text-graphite"
                              }`}
                            >
                              {tok.text}
                            </AuditNotation>
                            {space}
                          </span>
                        );
                      }

                      if (tok.highlightOrder === 2) {
                        return (
                          <span key={idx}>
                            <AuditNotation
                              type="highlight"
                              tone="highlight"
                              show={secondHighlightOn}
                              padding={[1, 3]}
                              duration={480}
                              className={`font-mono font-medium transition-opacity duration-200 ${
                                isLit ? "opacity-100 text-ink" : "opacity-25 text-graphite"
                              }`}
                            >
                              {tok.text}
                            </AuditNotation>
                            {space}
                          </span>
                        );
                      }

                      return (
                        <span
                          key={idx}
                          className={`transition-opacity duration-200 ${
                            isLit ? "opacity-100 text-graphite" : "opacity-25 text-muted"
                          }`}
                        >
                          {tok.text}
                          {space}
                        </span>
                      );
                    })}
                  </p>
                </div>

                {/* Layer 2: Deterministic Python Formula + Rolling Variance + Rough Notation Circle/Strike */}
                <div
                  ref={stepTwoCardRef}
                  className="rounded-[12px] border border-rule bg-sheet p-4 space-y-3 will-change-transform"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="inline-flex items-center gap-2 font-mono text-ink">
                      <ConflictInequalityMark size={16} />
                      <span>Python check · {activeCase.rule}</span>
                    </span>
                    <span className="font-mono text-[11.5px] text-redline tabular-nums">
                      {varianceReadout(varianceFraction, activeCase)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-11">
                    {/* Deck stated figure */}
                    <div className="rounded-[8px] border border-rule bg-paper px-3.5 py-2.5 sm:col-span-4">
                      <p className="font-mono text-[11px] text-muted">{activeCase.deckLabel}</p>
                      <div className="mt-1 font-mono text-[22px] font-medium tabular-nums text-ink">
                        <AuditNotation
                          key={`${activeCase.id}-${isDecideActive ? "strike" : "circle"}`}
                          type={isDecideActive ? "strike-through" : "circle"}
                          tone="redline"
                          show={isCheckActive}
                          strokeWidth={isDecideActive ? 2.2 : 1.8}
                          padding={isDecideActive ? [0, 2] : [2, 8]}
                          duration={480}
                        >
                          {activeCase.deckValue}
                        </AuditNotation>
                      </div>
                    </div>

                    {/* Scrubbed SVG connector line */}
                    <div className="hidden items-center justify-center sm:col-span-3 sm:flex">
                      <svg
                        width="100%"
                        height="28"
                        viewBox="0 0 120 28"
                        fill="none"
                        className="overflow-visible"
                        aria-hidden="true"
                      >
                        <path
                          ref={connectorPathRef}
                          d="M6 14 C36 14, 84 14, 114 14"
                          stroke="var(--color-redline)"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                        <text
                          x="60"
                          y="9"
                          textAnchor="middle"
                          fill="var(--color-redline)"
                          fontSize="10"
                          fontFamily="var(--font-jetbrains-mono), monospace"
                        >
                          {activeCase.connectorDelta}
                        </text>
                      </svg>
                    </div>

                    {/* Python derived figure */}
                    <div className="rounded-[8px] border border-rule bg-paper px-3.5 py-2.5 sm:col-span-4">
                      <p className="font-mono text-[11px] text-muted">
                        {activeCase.pythonLabel}
                      </p>
                      <div className="mt-1 font-mono text-[22px] font-medium tabular-nums text-ink">
                        <AuditNotation
                          key={`${activeCase.id}-underline`}
                          type="underline"
                          tone="tick"
                          show={isDecideActive}
                          strokeWidth={2.1}
                          padding={[1, 3]}
                          duration={480}
                        >
                          {activeCase.pythonValue}
                        </AuditNotation>
                      </div>
                    </div>
                  </div>

                  {/* Variance bar */}
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-sheet-raised">
                    <div
                      ref={varianceBarRef}
                      className="h-full w-full rounded-full bg-redline/80 will-change-transform"
                      style={
                        !isPinnedDesktop || reducedMotion
                          ? {
                              transform: `scaleX(${varianceFraction})`,
                              transformOrigin: "left center",
                            }
                          : undefined
                      }
                    />
                  </div>
                </div>

                {/* Layer 3: Founder Checkpoint + Export Gate Unlock */}
                <div
                  ref={stepThreeCardRef}
                  className={`rounded-[12px] border p-4 space-y-3 transition-colors will-change-transform ${
                    isDecideActive
                      ? "border-tick/50 bg-tick-tint"
                      : "border-rule bg-sheet"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-ink">
                      {isDecideActive ? (
                        <FounderTickMark size={18} />
                      ) : (
                        <ExportGateLock unlocked={false} size={18} />
                      )}
                      <span>
                        {isDecideActive
                          ? "Founder verified · Export gate unlocked"
                          : "Awaiting founder decision & evidence"}
                      </span>
                    </span>
                    <Badge tone={isDecideActive ? "tick" : "redline"}>
                      {isDecideActive ? "0 critical left · 200 OK" : "1 critical left · 422"}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 text-[12.5px] sm:grid-cols-2">
                    <div className="rounded-[8px] border border-rule bg-paper px-3 py-2">
                      <p className="font-mono text-[11px] text-muted">Primary evidence</p>
                      <p className="mt-0.5 font-medium text-ink">{activeCase.evidence}</p>
                    </div>
                    <div className="rounded-[8px] border border-rule bg-paper px-3 py-2">
                      <p className="font-mono text-[11px] text-muted">Fix list item queued</p>
                      <p className="mt-0.5 font-mono text-[12px] text-ink">
                        {activeCase.fixTarget} →{" "}
                        <AuditNotation
                          key={`${activeCase.id}-box`}
                          type="box"
                          tone="tick"
                          show={isDecideActive}
                          padding={[1, 4]}
                          strokeWidth={1.6}
                          duration={500}
                        >
                          {activeCase.pythonValue}
                        </AuditNotation>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
