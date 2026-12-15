"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, FileSpreadsheet, FileText, Lock, ShieldCheck } from "lucide-react";
import gsap from "gsap";
import { loadLandingGsap } from "@/lib/motion/landing-gsap";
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
import { Button } from "@/components/ui/button";
import { InteractiveGrid } from "@/components/ui/interactive-grid";
import { KineticText, type KineticSegment } from "@/components/ui/kinetic-text";

const HERO_HEADING_SEGMENTS: KineticSegment[] = [
  { text: "AI reads. Code checks." },
  {
    text: "You decide.",
    className: "italic text-ink",
    notation: {
      type: "underline",
      tone: "tick",
      strokeWidth: 2.2,
      padding: [1, 4],
      duration: 680,
    },
  },
];

interface LiveScenario {
  id: string;
  code: string;
  rule: string;
  fact: string;
  period: string;
  tolerance: string;
  gapSummary: string;
  left: {
    sourceCode: SourceCode;
    doc: string;
    location: string;
    value: string;
    quote: string;
    isFormula?: boolean;
  };
  right: {
    sourceCode: SourceCode;
    doc: string;
    location: string;
    value: string;
    quote: string;
    isFormula?: boolean;
  };
  evidenceSample: string;
}

const LIVE_SCENARIOS: LiveScenario[] = [
  {
    id: "C-06",
    code: "C-06",
    rule: "ARR_VS_MRR",
    fact: "ARR",
    period: "Oct 2026",
    tolerance: "> 5%",
    gapSummary: "24.6% variance between stated deck ARR and 12 × model MRR",
    left: {
      sourceCode: "A",
      doc: "deck.md",
      location: "Slide 3",
      value: "€380,000",
      quote: "€42k MRR · €380k ARR",
    },
    right: {
      sourceCode: "C",
      doc: "financial_model.csv",
      location: "2026-10 (derived)",
      value: "€504,000",
      quote: "12 × MRR €42,000 = €504,000",
      isFormula: true,
    },
    evidenceSample: "Stripe billing ledger, Oct 2026",
  },
  {
    id: "C-07",
    code: "C-07",
    rule: "RUNWAY",
    fact: "Runway",
    period: "Oct 2026",
    tolerance: "> 1.0 mo",
    gapSummary: "3.1 months variance between deck claim and cash ÷ net burn",
    left: {
      sourceCode: "A",
      doc: "deck.md",
      location: "Slide 6",
      value: "14.0 mo",
      quote: "Runway: 14 months",
    },
    right: {
      sourceCode: "C",
      doc: "financial_model.csv",
      location: "2026-10 (derived)",
      value: "10.9 mo",
      quote: "€653,000 cash ÷ €60,000 burn = 10.9 mo",
      isFormula: true,
    },
    evidenceSample: "Qonto bank statement, Oct 2026",
  },
  {
    id: "C-08",
    code: "C-08",
    rule: "OWNERSHIP_SUM",
    fact: "Fully diluted shares",
    period: "Nov 2026",
    tolerance: "> 0.1 pt",
    gapSummary: "Holder rows sum to 12,000,000 shares (99.17% of TOTAL row)",
    left: {
      sourceCode: "B",
      doc: "cap_table.csv",
      location: "TOTAL row",
      value: "12,100,000",
      quote: "TOTAL,total,,12100000,,2026-11-30",
    },
    right: {
      sourceCode: "B",
      doc: "cap_table.csv",
      location: "Sum of holders",
      value: "12,000,000",
      quote: "4.2M + 3.8M + 1.2M + 0.8M + 2.0M",
      isFormula: true,
    },
    evidenceSample: "Signed register of shares, Nov 2026",
  },
  {
    id: "C-09",
    code: "C-09",
    rule: "OPTION_POOL",
    fact: "Option pool",
    period: "Current",
    tolerance: "> 0.5 pt",
    gapSummary: "2.0 percentage point gap between deck slide and cap table",
    left: {
      sourceCode: "A",
      doc: "deck.md",
      location: "Slide 7",
      value: "12.0%",
      quote: "12% option pool (BSPCE)",
    },
    right: {
      sourceCode: "B",
      doc: "cap_table.csv",
      location: "BSPCE pool row",
      value: "10.0%",
      quote: "1,200,000 ÷ 12,000,000 = 10.0%",
      isFormula: true,
    },
    evidenceSample: "Board resolution BSPCE, 2026",
  },
];

const DOC_TREE: Array<{ code: SourceCode; name: string; kind: "csv" | "prose"; tag: string }> = [
  { code: "A", name: "deck.md", kind: "prose", tag: "LLM" },
  { code: "B", name: "cap_table.csv", kind: "csv", tag: "Code" },
  { code: "C", name: "financial_model.csv", kind: "csv", tag: "Code" },
  { code: "D", name: "updates/2026-10.md", kind: "prose", tag: "LLM" },
];

export function HeroSection({
  onTryDemo,
  demoLoading,
}: {
  onTryDemo: () => void;
  demoLoading: boolean;
}) {
  const { reducedMotion } = useMotionMode();
  const heroSectionRef = useRef<HTMLElement>(null);
  const heroCopyRef = useRef<HTMLDivElement>(null);
  const previewWrapRef = useRef<HTMLDivElement>(null);

  const [activeId, setActiveId] = useState<string>("C-06");
  const previewId = useId();
  const tabId = (id: string) => `${previewId}-tab-${id}`;
  const [selectedSides, setSelectedSides] = useState<Record<string, "left" | "right">>({});
  const [evidenced, setEvidenced] = useState<Record<string, boolean>>({});

  // Sequential choreographed Hero entrance — elements cascade cleanly instead of popping together
  useEffect(() => {
    if (reducedMotion || !heroCopyRef.current) return;
    const ctx = gsap.context(() => {
      const badge = heroCopyRef.current!.querySelector("[data-hero-badge]");
      const sub = heroCopyRef.current!.querySelector("[data-hero-sub]");
      const ctas = heroCopyRef.current!.querySelector("[data-hero-ctas]");
      const stats = heroCopyRef.current!.querySelector("[data-hero-stats]");

      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      if (badge) {
        tl.fromTo(badge, { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.42 }, 0);
      }
      if (sub) {
        tl.fromTo(sub, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55 }, 0.46);
      }
      if (ctas) {
        tl.fromTo(ctas, { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5 }, 0.6);
      }
      if (stats) {
        tl.fromTo(stats, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45 }, 0.74);
      }
    }, heroCopyRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  // Scroll-scrubbed Hero parallax exit + embedded app window depth settle (desktop only)
  useEffect(() => {
    if (reducedMotion || !previewWrapRef.current || !heroSectionRef.current) return;

    let cancelled = false;
    let mm: ReturnType<typeof import("gsap").default.matchMedia> | null = null;

    void (async () => {
      const { gsap } = await loadLandingGsap();
      if (cancelled || !previewWrapRef.current || !heroSectionRef.current) return;

      mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => {
        // Gentle parallax drift on Hero copy & InteractiveGrid as user scrolls into the product window
        if (heroCopyRef.current) {
          gsap.to(heroCopyRef.current, {
            y: -42,
            opacity: 0.25,
            scale: 0.975,
            ease: "none",
            scrollTrigger: {
              trigger: heroSectionRef.current,
              start: "top top",
              end: "42% top",
              scrub: 0.6,
              invalidateOnRefresh: true,
            },
          });
        }

        const gridSvg = heroSectionRef.current?.querySelector<SVGSVGElement>(
          '[data-slot="interactive-grid"]',
        );
        if (gridSvg) {
          gsap.to(gridSvg, {
            y: 44,
            ease: "none",
            scrollTrigger: {
              trigger: heroSectionRef.current,
              start: "top top",
              end: "bottom top",
              scrub: 0.6,
              invalidateOnRefresh: true,
            },
          });
        }

        // App window rises cleanly into flat focus as it enters the center viewport
        gsap.fromTo(
          previewWrapRef.current,
          { y: 38, scale: 0.965, transformOrigin: "50% 0%" },
          {
            y: 0,
            scale: 1,
            ease: "none",
            scrollTrigger: {
              trigger: previewWrapRef.current,
              start: "top 96%",
              end: "top 24%",
              scrub: 0.65,
              invalidateOnRefresh: true,
            },
          },
        );
      });
    })();

    return () => {
      cancelled = true;
      mm?.revert();
    };
  }, [reducedMotion]);

  const scenario = LIVE_SCENARIOS.find((s) => s.id === activeId) ?? LIVE_SCENARIOS[0];
  const chosenSide = selectedSides[scenario.id] ?? null;
  const replaced = chosenSide === "left" ? scenario.right : scenario.left;
  const fixTarget = replaced.isFormula ? `${replaced.doc} inputs` : `${replaced.doc}, ${replaced.location}`;
  const hasEvidence = Boolean(evidenced[scenario.id]);
  const isVerified = Boolean(chosenSide && hasEvidence);
  const chosenOption =
    chosenSide === "left"
      ? scenario.left
      : chosenSide === "right"
        ? scenario.right
        : null;

  const verifiedCount = LIVE_SCENARIOS.filter(
    (s) => Boolean(selectedSides[s.id]) && Boolean(evidenced[s.id]),
  ).length;

  return (
    <section
      ref={heroSectionRef}
      aria-labelledby="hero-heading"
      className="hero-atmosphere relative overflow-hidden border-b border-rule bg-sheet"
    >
      {/* Interactive Grid Backdrop behind Centered Editorial Hero */}
      <div className="relative pt-14 pb-12 md:pt-20 md:pb-16">
        <InteractiveGrid
          cellSize={44}
          className="will-change-transform [mask-image:radial-gradient(580px_circle_at_50%_46%,white,transparent)]"
        />

        <div className="workpaper-container relative z-10">
          <div ref={heroCopyRef} className="mx-auto max-w-3xl text-center space-y-6">
            <div
              data-hero-badge
              className="inline-flex items-center gap-2 rounded-full border border-rule bg-paper/90 px-3.5 py-1 text-[12.5px] font-medium text-graphite backdrop-blur-sm"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-tick" strokeWidth={1.7} aria-hidden="true" />
              <span>Pre-seed &amp; seed due diligence · Stateless</span>
            </div>

            <KineticText
              id="hero-heading"
              as="h1"
              mode="hero"
              delay={0.08}
              stagger={0.085}
              segments={HERO_HEADING_SEGMENTS}
              className="font-editorial text-[52px] leading-[1.02] text-ink sm:text-[66px] lg:text-[78px]"
            />

            <p
              data-hero-sub
              className="mx-auto max-w-xl text-[17px] leading-[1.6] text-graphite sm:text-[18px]"
            >
              Find the numbers in your data room that disagree, before an investor does.
            </p>

            <div
              data-hero-ctas
              className="flex flex-wrap items-center justify-center gap-3 pt-1"
            >
              <Link
                href="/workspace"
                data-testid="hero-open-workspace"
                className="pr-pressable inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-ink bg-ink px-6 py-3 text-[15px] font-medium text-sheet no-underline"
              >
                <span>Open Workspace</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
              </Link>
              <Button
                variant="secondary"
                size="lg"
                onClick={onTryDemo}
                disabled={demoLoading}
                data-testid="hero-try-demo"
              >
                {demoLoading ? "Loading demo…" : "Try the demo"}
              </Button>
            </div>

            <p
              data-hero-stats
              className="text-[12.5px] font-mono tabular-nums text-muted"
            >
              9 deterministic rules · 4 standard files · 0 files stored
            </p>
          </div>
        </div>
      </div>

      {/* Live Interactive Embedded Product Window */}
      <div className="workpaper-container relative z-10 pb-16 md:pb-24">
        <div id="preview" ref={previewWrapRef} className="scroll-mt-24 will-change-transform">
          <div className="app-window-frame">
            {/* Window Title Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-sheet-raised px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-rule-strong" />
                  <span className="h-2.5 w-2.5 rounded-full bg-rule-strong" />
                  <span className="h-2.5 w-2.5 rounded-full bg-rule-strong" />
                </div>
                <span className="font-mono text-[12px] text-graphite">
                  Brindille SAS / seed-data-room · interactive preview
                </span>
              </div>

              <div className="flex items-center gap-2 font-mono text-[11.5px] tabular-nums">
                <Badge tone={verifiedCount === LIVE_SCENARIOS.length ? "tick" : "redline"}>
                  {LIVE_SCENARIOS.length - verifiedCount} sample critical open
                </Badge>
                <span className="hidden text-muted sm:inline">Click a rule below to inspect</span>
              </div>
            </div>

            {/* 3-Pane Application Preview */}
            <div className="grid grid-cols-1 divide-y divide-rule lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              {/* Pane 1 (3 cols): Data Room Tree + Flagged Conflicts Queue */}
              <div className="bg-sheet/50 p-4 space-y-5 lg:col-span-3">
                <div>
                  <p className="px-2 text-[11.5px] font-medium text-muted">
                    Data room files
                  </p>
                  <ul className="mt-2 space-y-1">
                    {DOC_TREE.map((doc) => (
                      <li
                        key={doc.name}
                        className="flex items-center justify-between gap-2 rounded-[8px] px-2 py-1.5 text-[12.5px] text-graphite"
                      >
                        <span className="inline-flex min-w-0 items-center gap-2">
                          {doc.kind === "csv" ? (
                            <FileSpreadsheet
                              className="h-3.5 w-3.5 shrink-0 text-muted"
                              strokeWidth={1.6}
                              aria-hidden="true"
                            />
                          ) : (
                            <FileText
                              className="h-3.5 w-3.5 shrink-0 text-muted"
                              strokeWidth={1.6}
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate font-mono text-[12px] text-ink">
                            {doc.name}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-muted">
                          {doc.tag}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="px-2 text-[11.5px] font-medium text-muted">
                    Flagged contradictions
                  </p>
                  <div
                    role="tablist"
                    aria-label="Sample conflicts in product preview"
                    aria-orientation="vertical"
                    className="mt-2 space-y-1"
                  >
                    {LIVE_SCENARIOS.map((item, index) => {
                      const active = item.id === scenario.id;
                      const done = Boolean(selectedSides[item.id] && evidenced[item.id]);
                      return (
                        <button
                          key={item.id}
                          id={tabId(item.id)}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          aria-controls={`${previewId}-panel`}
                          tabIndex={active ? 0 : -1}
                          onClick={() => setActiveId(item.id)}
                          onKeyDown={(e) => {
                            const next = nextTabIndex(e.key, index, LIVE_SCENARIOS.length);
                            if (next === null) return;
                            e.preventDefault();
                            setActiveId(LIVE_SCENARIOS[next].id);
                            document.getElementById(tabId(LIVE_SCENARIOS[next].id))?.focus();
                          }}
                          className={`pr-pressable flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] cursor-pointer transition-colors ${
                            active
                              ? "border border-rule-strong bg-paper text-ink"
                              : "border border-transparent text-graphite pr-hover-surface hover:text-ink"
                          }`}
                        >
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                done ? "bg-tick" : "bg-redline"
                              }`}
                            />
                            <span className="truncate font-medium">{item.fact}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-muted">
                            {item.rule}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Pane 2 (5 cols): Source Quote vs Computed Arithmetic Comparison */}
              <div
                id={`${previewId}-panel`}
                role="tabpanel"
                aria-labelledby={tabId(scenario.id)}
                tabIndex={0}
                className="p-5 sm:p-6 space-y-5 lg:col-span-5"
                key={scenario.id}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[12px] text-muted">{scenario.code}</span>
                      <h2 className="font-display text-[20px] text-ink">{scenario.fact}</h2>
                      <span className="text-[12.5px] text-muted">{scenario.period}</span>
                    </div>
                    <p className="mt-1 text-[13.5px] text-graphite">{scenario.gapSummary}</p>
                  </div>
                  <Badge tone="redline">
                    <ConflictInequalityMark size={13} />
                    {scenario.rule}
                  </Badge>
                </div>

                {/* Side-by-side conflicting evidence with staggered entrance on rule switch */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(["left", "right"] as const).map((side, sideIdx) => {
                    const data = scenario[side];
                    const isPicked = chosenSide === side;
                    return (
                      <div
                        key={side}
                        style={{ animationDelay: `${sideIdx * 65}ms` }}
                        className={`pr-reveal-up rounded-[10px] border p-4 space-y-3 transition-colors ${
                          isPicked
                            ? "border-ink bg-ink-subtle"
                            : "border-rule bg-sheet-raised/60"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <SourceBadge code={data.sourceCode} className="mt-0.5" />
                          <div className="min-w-0">
                            <p className="truncate font-mono text-[12px] font-medium text-ink">
                              {data.doc}
                            </p>
                            <p className="truncate text-[11px] text-muted">{data.location}</p>
                          </div>
                        </div>

                        <div className="font-mono text-[26px] font-medium tracking-tight tabular-nums text-ink">
                          {isVerified ? (
                            <AuditNotation
                              key={`${scenario.id}-${side}-${isPicked ? "ok" : "no"}`}
                              type={isPicked ? "underline" : "strike-through"}
                              tone={isPicked ? "tick" : "redline"}
                              show={true}
                              strokeWidth={2.1}
                              padding={[1, 3]}
                              duration={480}
                            >
                              {data.value}
                            </AuditNotation>
                          ) : (
                            data.value
                          )}
                        </div>

                        <div className="rounded-[6px] border border-rule bg-paper px-2.5 py-2 text-[12px] text-graphite">
                          {data.isFormula ? (
                            <span className="font-mono text-ink">{data.quote}</span>
                          ) : (
                            <span className="inline-flex items-start gap-1.5">
                              <QuoteVerifiedMark className="mt-0.5 h-3.5 w-3.5" />
                              <mark className="rounded-[2px] bg-highlight px-1 text-ink">
                                “{data.quote}”
                              </mark>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 rounded-[8px] border border-rule bg-sheet-raised px-3.5 py-2.5 text-[12.5px]">
                  <span className="text-graphite">
                    Tolerance threshold:{" "}
                    <strong className="font-mono text-ink">{scenario.tolerance}</strong>
                  </span>
                  <span className="font-mono text-muted">Deterministic Python check</span>
                </div>
              </div>

              {/* Pane 3 (4 cols): Interactive Founder Checkpoint Inspector */}
              <div className="flex flex-col justify-between bg-sheet/30 p-5 sm:p-6 space-y-5 lg:col-span-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold text-ink">Founder checkpoint</p>
                    <span data-testid="hero-selection-state" className="text-[11.5px] text-muted">
                      {isVerified ? "Decided" : chosenOption ? `Selected: ${chosenOption.value}` : "No default selected"}
                    </span>
                  </div>

                  {/* Interactive value picker */}
                  <div
                    role="radiogroup"
                    aria-label={`Verified value for ${scenario.fact}`}
                    className="space-y-2"
                  >
                    {(["left", "right"] as const).map((side, index, sides) => {
                      const opt = scenario[side];
                      const active = chosenSide === side;
                      const pick = (next: "left" | "right") =>
                        setSelectedSides((prev) => ({ ...prev, [scenario.id]: next }));
                      return (
                        <button
                          key={side}
                          id={`${previewId}-${scenario.id}-${side}`}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          tabIndex={active || (!chosenSide && index === 0) ? 0 : -1}
                          onClick={() => pick(side)}
                          onKeyDown={(e) => {
                            const next = nextTabIndex(e.key, index, sides.length);
                            if (next === null || e.key === "Home" || e.key === "End") return;
                            e.preventDefault();
                            pick(sides[next]);
                            document.getElementById(`${previewId}-${scenario.id}-${sides[next]}`)?.focus();
                          }}
                          data-selected={active ? "true" : "false"}
                          className="pr-option-row flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={`inline-flex h-4 w-4 items-center justify-center rounded-full border ${
                                active ? "border-ink bg-ink text-sheet" : "border-field"
                              }`}
                            >
                              {active ? <Check className="h-2.5 w-2.5" strokeWidth={2.5} /> : null}
                            </span>
                            <span className="font-mono text-[14px] font-medium tabular-nums text-ink">
                              {opt.value}
                            </span>
                          </span>
                          <span className="text-[11.5px] text-muted">{opt.doc}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Mandatory evidence toggle */}
                  <label className="flex min-h-[42px] cursor-pointer items-start gap-2.5 rounded-[10px] border border-rule bg-paper p-3 text-[12.5px] text-ink">
                    <input
                      type="checkbox"
                      checked={hasEvidence}
                      onChange={(e) =>
                        setEvidenced((prev) => ({
                          ...prev,
                          [scenario.id]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
                    />
                    <span>
                      <strong className="font-medium">Attach evidence:</strong>{" "}
                      <span className="text-graphite">{scenario.evidenceSample}</span>
                    </span>
                  </label>
                </div>

                {/* Live Export Gate Preview */}
                <div
                  className={`rounded-[10px] border p-3.5 space-y-2 transition-colors ${
                    isVerified
                      ? "border-tick/50 bg-tick-tint"
                      : "border-rule bg-paper"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-ink">
                      {isVerified ? (
                        <FounderTickMark size={18} />
                      ) : (
                        <ExportGateLock unlocked={false} size={18} />
                      )}
                      {isVerified ? "Decision verified" : "Export gate locked"}
                    </span>
                    <Badge tone={isVerified ? "tick" : "redline"}>
                      {isVerified ? "Ready" : "422 locked"}
                    </Badge>
                  </div>

                  <p className="text-[12px] text-graphite">
                    {isVerified && chosenOption ? (
                      <>
                        Fact sheet updated to{" "}
                        <strong className="font-mono text-ink">{chosenOption.value}</strong>.
                        Fix queued for{" "}
                        <strong className="font-mono text-ink">{fixTarget}</strong>.
                      </>
                    ) : chosenOption ? (
                      "Check the supporting evidence box above to verify this decision."
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                        Select a value and attach evidence above to test the checkpoint.
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
