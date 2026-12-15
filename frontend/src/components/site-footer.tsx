"use client";

import { useEffect, useId, useRef, type PointerEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { loadLandingGsap } from "@/lib/motion/landing-gsap";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { ProofroomLogo } from "@/components/proofroom-logo";

const REPO_URL = "https://github.com/lidxgoesgiri/proofroom";

const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/", label: "Overview" },
      { href: "/workspace", label: "Upload" },
      { href: "/review", label: "Review" },
      { href: "/report", label: "Report" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: REPO_URL, label: "Source code" },
      { href: `${REPO_URL}/blob/main/api/openapi.yaml`, label: "API contract" },
      { href: `${REPO_URL}/blob/main/docs/eval.md`, label: "Evaluation" },
      { href: `${REPO_URL}/blob/main/docs/submission/responsible-ai.md`, label: "Responsible AI" },
    ],
  },
];

/**
 * Editorial SaaS footer featuring brand and link columns, a legal line, and a monumental
 * edge-to-edge etched `Proofroom` wordmark that fades cleanly into the canvas
 * and illuminates subtly under pointer hover.
 * Dark/Light theme toggle lives exclusively in SiteNavbar.
 */
export function SiteFooter() {
  const { theme, reducedMotion } = useMotionMode();
  const pathname = usePathname();
  const uid = useId().replace(/:/g, "");
  const footerRef = useRef<HTMLElement>(null);
  const topBarRef = useRef<HTMLDivElement>(null);
  const wordmarkWrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const spotGradRef = useRef<SVGRadialGradientElement>(null);
  const spotLayerRef = useRef<SVGTextElement>(null);

  const isDark = theme === "dark";
  const isLanding = pathname === "/";

  // Continuous scroll-scrubbed reveal on the landing page only;
  // app routes (/workspace, /review, /report) render the footer at full clarity immediately.
  useEffect(() => {
    if (!isLanding || reducedMotion || !footerRef.current || !wordmarkWrapRef.current) {
      return;
    }

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void (async () => {
      const { gsap } = await loadLandingGsap();
      if (cancelled || !footerRef.current || !wordmarkWrapRef.current) return;

      const ctx = gsap.context(() => {
        if (topBarRef.current) {
          gsap.fromTo(
            topBarRef.current,
            { y: 18, opacity: 0.25 },
            {
              y: 0,
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: footerRef.current,
                start: "top 98%",
                end: "bottom bottom",
                scrub: 0.5,
                invalidateOnRefresh: true,
              },
            },
          );
        }

        gsap.fromTo(
          wordmarkWrapRef.current,
          { y: 52, scale: 0.94, opacity: 0.14, transformOrigin: "50% 100%" },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            ease: "none",
            scrollTrigger: {
              trigger: footerRef.current,
              start: "top 99%",
              end: "bottom bottom",
              scrub: 0.65,
              invalidateOnRefresh: true,
            },
          },
        );
      }, footerRef);

      cleanup = () => ctx.revert();
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [isLanding, reducedMotion]);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || !svgRef.current || !spotGradRef.current || !spotLayerRef.current) {
      return;
    }
    const rect = svgRef.current.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    spotGradRef.current.setAttribute("cx", `${xPct.toFixed(1)}%`);
    spotGradRef.current.setAttribute("cy", `${yPct.toFixed(1)}%`);
    spotLayerRef.current.style.opacity = "1";
  };

  const handlePointerLeave = () => {
    if (spotLayerRef.current) {
      spotLayerRef.current.style.opacity = "0";
    }
  };

  const strokeGradId = `pr-wordmark-stroke-${uid}`;
  const fillGradId = `pr-wordmark-fill-${uid}`;
  const spotGradId = `pr-wordmark-spot-${uid}`;

  return (
    <footer
      ref={footerRef}
      className="no-print mt-auto overflow-hidden border-t border-rule bg-sheet pt-8 pb-3 sm:pt-10"
    >
      <div className="workpaper-container">
        {/* Brand, link columns and legal line */}
        <div ref={topBarRef} className="will-change-transform">
          <div className="flex flex-col gap-10 md:flex-row md:justify-between">
            <div className="max-w-[34ch] space-y-3">
              <Link
                href="/"
                className="inline-flex items-center gap-2 text-[15px] font-semibold text-ink no-underline"
              >
                <ProofroomLogo size="sm" />
                Proofroom
              </Link>
              <p className="text-[13px] leading-relaxed text-graphite">
                Finds the numbers that disagree across your data room, before an investor does.
              </p>
            </div>

            <nav aria-label="Footer" className="grid grid-cols-2 gap-x-16 gap-y-8">
              {FOOTER_COLUMNS.map((column) => (
                <div key={column.title} className="space-y-3">
                  <h2 className="text-[13px] font-medium text-ink">{column.title}</h2>
                  <ul className="space-y-2.5 text-[13px]">
                    {column.links.map((link) => (
                      <li key={link.label}>
                        {link.href.startsWith("/") ? (
                          <Link
                            href={link.href}
                            className="text-graphite no-underline transition-colors hover:text-ink"
                          >
                            {link.label}
                          </Link>
                        ) : (
                          <a
                            href={link.href}
                            target="_blank"
                            rel="noreferrer"
                            className="text-graphite no-underline transition-colors hover:text-ink"
                          >
                            {link.label}
                            <span className="sr-only"> (opens in a new tab)</span>
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>

          <div className="mt-10 flex flex-col gap-2 border-t border-rule pt-5 text-[12px] text-muted md:flex-row md:items-center md:justify-between">
            <p className="flex flex-wrap gap-x-4 gap-y-1">
              <span>© 2026 Proofroom</span>
              <a
                href={`${REPO_URL}/blob/main/LICENSE`}
                target="_blank"
                rel="noreferrer"
                className="text-muted no-underline transition-colors hover:text-ink"
              >
                MIT license<span className="sr-only"> (opens in a new tab)</span>
              </a>
              <a
                href="https://ai-agents-founders-hetic-26.devpost.com/"
                target="_blank"
                rel="noreferrer"
                className="text-muted no-underline transition-colors hover:text-ink"
              >
                Built for the AI Agents for Founders Challenge 2026
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
            <p>Not a legal, tax or accounting audit.</p>
          </div>
        </div>

        {/* Monumental Edge-to-Edge Etched Wordmark */}
        <div
          ref={wordmarkWrapRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          aria-hidden="true"
          className="relative mt-6 select-none sm:mt-9 will-change-transform [mask-image:linear-gradient(to_bottom,black_24%,rgba(0,0,0,0.6)_70%,transparent_99%)]"
        >
          <svg
            ref={svgRef}
            viewBox="0 0 1200 220"
            className="block h-auto w-full overflow-visible"
            role="presentation"
          >
            <defs>
              {/* Etched hairline stroke fading softly downward */}
              <linearGradient id={strokeGradId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={isDark ? "#F5F5F2" : "#141413"}
                  stopOpacity={isDark ? "0.30" : "0.28"}
                />
                <stop
                  offset="62%"
                  stopColor={isDark ? "#F5F5F2" : "#141413"}
                  stopOpacity={isDark ? "0.13" : "0.13"}
                />
                <stop
                  offset="100%"
                  stopColor={isDark ? "#F5F5F2" : "#141413"}
                  stopOpacity="0.015"
                />
              </linearGradient>

              {/* Subtle interior depth fill fading into canvas */}
              <linearGradient id={fillGradId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={isDark ? "#FFFFFF" : "#141413"}
                  stopOpacity={isDark ? "0.065" : "0.055"}
                />
                <stop
                  offset="74%"
                  stopColor={isDark ? "#FFFFFF" : "#141413"}
                  stopOpacity={isDark ? "0.018" : "0.015"}
                />
                <stop
                  offset="100%"
                  stopColor={isDark ? "#FFFFFF" : "#141413"}
                  stopOpacity="0"
                />
              </linearGradient>

              {/* Interactive cursor-tracking illumination stroke */}
              <radialGradient
                ref={spotGradRef}
                id={spotGradId}
                cx="50%"
                cy="45%"
                r="24%"
                gradientUnits="objectBoundingBox"
              >
                <stop
                  offset="0%"
                  stopColor={isDark ? "#34D399" : "#157A4F"}
                  stopOpacity={isDark ? "0.72" : "0.58"}
                />
                <stop
                  offset="55%"
                  stopColor={isDark ? "#F5F5F2" : "#141413"}
                  stopOpacity={isDark ? "0.26" : "0.22"}
                />
                <stop
                  offset="100%"
                  stopColor={isDark ? "#F5F5F2" : "#141413"}
                  stopOpacity="0"
                />
              </radialGradient>
            </defs>

            {/* Base etched monumental wordmark */}
            <text
              x="600"
              y="186"
              textAnchor="middle"
              fill={`url(#${fillGradId})`}
              stroke={`url(#${strokeGradId})`}
              strokeWidth="1.65"
              strokeLinejoin="round"
              transform="translate(22, 0) skewX(-7)"
              style={{
                fontFamily: "var(--font-plus-jakarta), system-ui, sans-serif",
                fontWeight: 700,
                fontSize: "218px",
                letterSpacing: "-0.025em",
              }}
            >
              Proofroom
            </text>

            {/* Interactive pointer-lit etched overlay */}
            <text
              ref={spotLayerRef}
              x="600"
              y="186"
              textAnchor="middle"
              fill="none"
              stroke={`url(#${spotGradId})`}
              strokeWidth="2"
              strokeLinejoin="round"
              transform="translate(22, 0) skewX(-7)"
              style={{
                fontFamily: "var(--font-plus-jakarta), system-ui, sans-serif",
                fontWeight: 700,
                fontSize: "218px",
                letterSpacing: "-0.025em",
                opacity: 0,
                transition: "opacity 220ms ease-out",
              }}
            >
              Proofroom
            </text>
          </svg>
        </div>
      </div>
    </footer>
  );
}
