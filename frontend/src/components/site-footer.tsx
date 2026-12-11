"use client";

import { useEffect, useId, useRef, type PointerEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { loadLandingGsap } from "@/lib/motion/gsap";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { ProofroomLogo } from "@/components/proofroom-logo";

/**
 * Editorial SaaS footer featuring a single-row utility bar and a monumental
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
        {/* Clean Single-Row Top Utility Bar */}
        <div
          ref={topBarRef}
          className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between will-change-transform"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[13px] font-medium text-graphite">
              <ProofroomLogo size="sm" />
              <span>Copyright © 2026 Proofroom</span>
            </div>
            <p className="text-[12px] text-muted">
              Stateless numeric tie-out · Not a legal, tax, or accounting audit
            </p>
          </div>

          <nav
            aria-label="Footer"
            className="flex items-center gap-0.5 self-start rounded-[10px] border border-rule bg-paper p-1 text-[12.5px] text-graphite md:self-auto"
          >
            {[
              { href: "/", label: "Overview" },
              { href: "/workspace", label: "Workspace" },
              { href: "/review", label: "Review" },
              { href: "/report", label: "Report" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="pr-hover-surface rounded-[7px] px-2.5 py-1 hover:text-ink no-underline transition-colors"
              >
                {item.label}
              </Link>
            ))}
          </nav>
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
