"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { loadLandingGsap } from "@/lib/motion/landing-gsap";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { TickmarkLegend } from "@/components/tickmarks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InteractiveGrid } from "@/components/ui/interactive-grid";
import { KineticText, type KineticSegment } from "@/components/ui/kinetic-text";
import { NINE_RULES } from "@/features/landing/story";

const CTA_HEADING_SEGMENTS: KineticSegment[] = [
  { text: "Reconcile your data room" },
  {
    text: "before diligence starts.",
    notation: {
      type: "underline",
      tone: "tick",
      strokeWidth: 2,
      padding: [1, 3],
      duration: 620,
    },
  },
];

const RULE_DETAILS: Record<string, { check: string; tolerance: string }> = {
  SAME_FACT_DIFF: { check: "Same fact and month disagree across documents", tolerance: "> 1% / any" },
  ARR_VS_MRR: { check: "Stated ARR vs 12 × MRR", tolerance: "> 5%" },
  RUNWAY: { check: "Stated runway vs cash ÷ net burn", tolerance: "> 1.0 mo" },
  OWNERSHIP_SUM: { check: "Cap table holder rows vs TOTAL row", tolerance: "> 0.1 pt" },
  OPTION_POOL: { check: "Deck option pool vs cap table", tolerance: "> 0.5 pt" },
  ROUND_TERMS: { check: "Round size or pre-money vs cap table", tolerance: "> 1%" },
  REVENUE_VS_CUSTOMERS: { check: "ARPA vs MRR ÷ paying customers", tolerance: "> 10%" },
  GROWTH_IMPLIED: { check: "Claimed MoM growth vs two MRR points", tolerance: "> 3 pts" },
  STALE_FACT: { check: "Deck figure older than latest investor update", tolerance: "Any change" },
};

// Same wording as NOT_CHECKED in backend/app/run/model.py, which every readiness report prints.
const NOT_CHECKED_SCOPE = [
  "Bank statements",
  "Customer contracts and revenue recognition",
  "IP assignments and employment contracts",
  "Tax and social filings",
  "Shareholder agreements and legal terms",
  "Spreadsheet formulas (only exported CSV values are read)",
];

/**
 * Audit Rules specification table + scope sidebar + Closing editorial CTA.
 * Every element scrubs continuously with GSAP ScrollTrigger all the way to page bottom.
 */
export function RulesAndCtaSection({
  onTryDemo,
  demoLoading,
}: {
  onTryDemo: () => void;
  demoLoading: boolean;
}) {
  const { reducedMotion } = useMotionMode();
  const sectionRef = useRef<HTMLElement>(null);
  const rulesCardRef = useRef<HTMLDivElement>(null);
  const tableBodyRef = useRef<HTMLTableSectionElement>(null);
  const asideWrapRef = useRef<HTMLDivElement>(null);
  const ctaCardRef = useRef<HTMLDivElement>(null);
  const ctaActionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion || !sectionRef.current) return;

    let cancelled = false;
    let mm: ReturnType<typeof import("gsap").default.matchMedia> | null = null;

    void (async () => {
      const { gsap } = await loadLandingGsap();
      if (cancelled || !sectionRef.current) return;

      mm = gsap.matchMedia();

      const setupShared = () => {
        // 9 audit rule rows scrub sequentially one-by-one from top to bottom
        if (tableBodyRef.current) {
          const rows = gsap.utils.toArray<HTMLElement>(
            "[data-rule-row]",
            tableBodyRef.current,
          );
          gsap.fromTo(
            rows,
            { opacity: 0.12, y: 16 },
            {
              opacity: 1,
              y: 0,
              stagger: 0.08,
              ease: "none",
              scrollTrigger: {
                trigger: tableBodyRef.current,
                start: "top 92%",
                end: "bottom 60%",
                scrub: 0.55,
                invalidateOnRefresh: true,
              },
            },
          );
        }

        // Not-checked bullets scrub in sequentially
        if (asideWrapRef.current) {
          const bullets = gsap.utils.toArray<HTMLElement>(
            "[data-not-checked-item]",
            asideWrapRef.current,
          );
          if (bullets.length > 0) {
            gsap.fromTo(
              bullets,
              { opacity: 0.16, y: 12 },
              {
                opacity: 1,
                y: 0,
                stagger: 0.09,
                ease: "none",
                scrollTrigger: {
                  trigger: asideWrapRef.current,
                  start: "center 92%",
                  end: "bottom 68%",
                  scrub: 0.55,
                  invalidateOnRefresh: true,
                },
              },
            );
          }
        }

        // Closing CTA container & buttons scrub cleanly to full opacity before page bottom
        if (ctaCardRef.current) {
          gsap.fromTo(
            ctaCardRef.current,
            { y: 42, scale: 0.965, opacity: 0.25 },
            {
              y: 0,
              scale: 1,
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: ctaCardRef.current,
                start: "top 96%",
                end: "bottom 88%",
                scrub: 0.65,
                invalidateOnRefresh: true,
              },
            },
          );
        }

        if (ctaActionsRef.current && ctaCardRef.current) {
          gsap.fromTo(
            ctaActionsRef.current,
            { y: 20, opacity: 0.2 },
            {
              y: 0,
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: ctaCardRef.current,
                start: "top 90%",
                end: "bottom 86%",
                scrub: 0.6,
                invalidateOnRefresh: true,
              },
            },
          );
        }
      };

      mm.add("(min-width: 1024px)", () => {
        setupShared();

        if (rulesCardRef.current) {
          gsap.fromTo(
            rulesCardRef.current,
            { x: -24, y: 36, opacity: 0.25 },
            {
              x: 0,
              y: 0,
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: rulesCardRef.current,
                start: "top 95%",
                end: "top 54%",
                scrub: 0.65,
                invalidateOnRefresh: true,
              },
            },
          );
        }

        if (asideWrapRef.current) {
          const asideCards = gsap.utils.toArray<HTMLElement>(
            "[data-rules-aside]",
            asideWrapRef.current,
          );
          asideCards.forEach((card, idx) => {
            gsap.fromTo(
              card,
              { x: 24, y: 38 + idx * 14, opacity: 0.22 },
              {
                x: 0,
                y: 0,
                opacity: 1,
                ease: "none",
                scrollTrigger: {
                  trigger: card,
                  start: "top 95%",
                  end: "top 58%",
                  scrub: 0.65,
                  invalidateOnRefresh: true,
                },
              },
            );
          });
        }
      });

      mm.add("(max-width: 1023px)", () => {
        setupShared();

        if (rulesCardRef.current) {
          gsap.fromTo(
            rulesCardRef.current,
            { y: 28, opacity: 0.3 },
            {
              y: 0,
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: rulesCardRef.current,
                start: "top 94%",
                end: "top 64%",
                scrub: 0.55,
                invalidateOnRefresh: true,
              },
            },
          );
        }

        if (asideWrapRef.current) {
          const asideCards = gsap.utils.toArray<HTMLElement>(
            "[data-rules-aside]",
            asideWrapRef.current,
          );
          asideCards.forEach((card) => {
            gsap.fromTo(
              card,
              { y: 26, opacity: 0.3 },
              {
                y: 0,
                opacity: 1,
                ease: "none",
                scrollTrigger: {
                  trigger: card,
                  start: "top 94%",
                  end: "top 66%",
                  scrub: 0.55,
                  invalidateOnRefresh: true,
                },
              },
            );
          });
        }
      });
    })();

    return () => {
      cancelled = true;
      mm?.revert();
    };
  }, [reducedMotion]);

  return (
    <section
      ref={sectionRef}
      id="rules"
      aria-labelledby="rules-heading"
      className="overflow-x-clip bg-sheet py-20 md:py-24"
    >
      <div className="workpaper-container space-y-16">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left 7 cols: Full 9-rule specification */}
          <div
            ref={rulesCardRef}
            className="workpaper-sheet overflow-hidden lg:col-span-7 will-change-transform"
          >
            <div className="border-b border-rule bg-sheet-raised px-5 py-4">
              <h2 id="rules-heading" className="font-display text-[20px] text-ink">
                Nine deterministic audit rules
              </h2>
              <p className="mt-0.5 text-[13px] text-graphite">
                Critical conflicts block export until decided with evidence. Warnings can be
                deferred with a written reason.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-rule font-mono text-[11.5px] text-muted">
                    <th className="px-4 py-2.5 font-normal">Rule</th>
                    <th className="px-4 py-2.5 font-normal">Check</th>
                    <th className="px-4 py-2.5 text-right font-normal">Threshold</th>
                    <th className="px-4 py-2.5 text-right font-normal">Severity</th>
                  </tr>
                </thead>
                <tbody ref={tableBodyRef} className="divide-y divide-rule">
                  {NINE_RULES.map((rule) => {
                    const meta = RULE_DETAILS[rule.name];
                    return (
                      <tr
                        key={rule.name}
                        data-rule-row
                        className="pr-hover-surface will-change-transform"
                      >
                        <td className="px-4 py-2.5 font-mono text-[12px] text-ink whitespace-nowrap">
                          {rule.name}
                        </td>
                        <td className="px-4 py-2.5 text-graphite">{meta.check}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-[12px] tabular-nums text-ink whitespace-nowrap">
                          {meta.tolerance}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <Badge tone={rule.severity === "critical" ? "redline" : "neutral"}>
                            {rule.severity}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right 5 cols: Tie-out legend + explicit Not checked scope */}
          <div ref={asideWrapRef} className="space-y-5 lg:col-span-5">
            <div data-rules-aside className="will-change-transform">
              <TickmarkLegend compact />
            </div>
            <aside
              data-rules-aside
              className="workpaper-sheet p-5 space-y-2.5 will-change-transform"
            >
              <p className="font-display text-[16px] text-ink">Explicitly not checked</p>
              <p className="text-[13px] text-graphite">
                Every readiness report lists this boundary verbatim so investors see the exact
                scope.
              </p>
              <ul className="list-disc space-y-1 pl-4 text-[13px] text-graphite">
                {NOT_CHECKED_SCOPE.map((item) => (
                  <li key={item} data-not-checked-item className="will-change-transform">
                    {item}
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        </div>

        {/* Editorial Closing CTA — strictly routes to /workspace */}
        <div
          ref={ctaCardRef}
          className="workpaper-sheet relative overflow-hidden p-7 sm:p-10 will-change-transform"
        >
          <InteractiveGrid
            cellSize={40}
            className="[mask-image:radial-gradient(460px_circle_at_78%_50%,white,transparent)]"
          />

          <div className="relative z-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="space-y-2">
              <KineticText
                as="h2"
                mode="scroll-scrub"
                scrubStart="top 94%"
                scrubEnd="bottom 86%"
                segments={CTA_HEADING_SEGMENTS}
                className="font-editorial text-[36px] text-ink sm:text-[44px]"
              />
              <p className="prose-measure text-[15px] text-graphite">
                Open the dedicated upload workspace for your own files, or explore the
                Brindille SAS sample run right away.
              </p>
            </div>

            <div
              ref={ctaActionsRef}
              className="flex shrink-0 flex-wrap items-center gap-3 will-change-transform"
            >
              <Link
                href="/workspace"
                data-testid="footer-open-workspace"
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
              >
                {demoLoading ? "Loading demo…" : "Try the demo"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
