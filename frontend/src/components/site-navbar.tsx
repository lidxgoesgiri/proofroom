"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Menu, Moon, Sun, X } from "lucide-react";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { cn } from "@/lib/utils";
import type { Usage } from "@/lib/api/types";
import { ProofroomLogo } from "@/components/proofroom-logo";
import { Button } from "@/components/ui/button";

export type NavContext = "landing" | "workspace" | "review" | "report" | "not-found";

const LANDING_LINKS = [
  { href: "#preview", label: "Product" },
  { href: "#how-it-works", label: "Workflow" },
  { href: "#capabilities", label: "Capabilities" },
  { href: "#rules", label: "Audit rules" },
] as const;

const WORKFLOW_STEPS = [
  { id: "workspace", step: "1", href: "/workspace", label: "Upload" },
  { id: "review", step: "2", href: "/review", label: "Review" },
  { id: "report", step: "3", href: "/report", label: "Report" },
] as const;

/**
 * Minimalist Dark / Light Mode toggle placed exclusively in the top navbar.
 */
export function ThemeToggleButton() {
  const { theme, toggleTheme } = useMotionMode();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={isDark}
      data-testid="navbar-theme-toggle"
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="pr-pressable pr-hover-surface pr-hover-ink inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-rule bg-paper text-graphite hover:text-ink cursor-pointer"
    >
      {isDark ? (
        <Sun className="h-[16px] w-[16px]" strokeWidth={1.6} aria-hidden="true" />
      ) : (
        <Moon className="h-[16px] w-[16px]" strokeWidth={1.6} aria-hidden="true" />
      )}
    </button>
  );
}

/**
 * Unified single-row top navbar across Landing and App routes.
 * - Landing (`/`): Brand · Section anchors · Theme toggle + Demo + Open Workspace CTA
 * - App routes (`/workspace`, `/review`, `/report`): Brand (back to `/`) · 1 → 2 → 3 workflow stepper · Compact run pill + Theme toggle
 */
export function SiteNavbar({
  context,
  onTryDemo,
  demoLoading = false,
  runId,
  usage,
  factCount,
}: {
  context: NavContext;
  onTryDemo?: () => void;
  demoLoading?: boolean;
  runId?: string;
  usage?: Usage;
  factCount?: number;
}) {
  const isLanding = context === "landing";
  // Below 1024px the section links move into a disclosure menu, so the header never wraps or overflows.
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const runSummary =
    runId && typeof factCount === "number"
      ? `${usage?.mode === "recorded" ? "Recorded demo" : runId} · ${factCount} facts`
      : runId;

  return (
    <header className="no-print sticky top-0 z-40 border-b border-rule bg-sheet/80 backdrop-blur-md">
      <div className="workpaper-container flex h-[var(--header-height)] items-center justify-between gap-2 sm:gap-3">
        {/* Left: Brand mark (always returns to `/` overview) */}
        <Link
          href="/"
          aria-label="Proofroom home"
          className="inline-flex min-h-[40px] shrink-0 items-center gap-2.5 text-[16px] font-semibold tracking-[-0.02em] text-ink no-underline"
        >
          <ProofroomLogo size="md" />
          <span translate="no" className={cn(!isLanding && "hidden sm:inline")}>
            Proofroom
          </span>
        </Link>

        {/* Center: Quiet section links (landing) OR clean 1 → 2 → 3 workflow bar (app routes) */}
        {isLanding ? (
          <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
            {LANDING_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="pr-hover-surface inline-flex min-h-[34px] items-center whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium text-graphite hover:text-ink no-underline transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>
        ) : (
          <nav
            aria-label="Workflow steps"
            className="flex items-center gap-0.5 rounded-full border border-rule bg-paper p-1"
          >
            {WORKFLOW_STEPS.map((item) => {
              const active = context === item.id;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-[30px] items-center gap-1 rounded-full px-2.5 text-[12.5px] font-medium no-underline transition-colors sm:gap-1.5 sm:px-3 sm:text-[13px]",
                    active
                      ? "bg-ink text-sheet"
                      : "text-graphite hover:text-ink",
                  )}
                >
                  <span
                    className={cn(
                      "font-mono text-[11px]",
                      active ? "opacity-75" : "text-muted",
                    )}
                  >
                    {item.step}
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        )}

        {/* Right: Single compact run summary (app) + Exclusive Theme Toggle + Landing CTA */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          {!isLanding && runSummary ? (
            <span className="hidden items-center rounded-full border border-rule bg-paper px-3 py-1 font-mono text-[11.5px] tabular-nums text-graphite lg:inline-flex">
              {runSummary}
            </span>
          ) : null}

          <ThemeToggleButton />

          {isLanding ? (
            <>
              {onTryDemo ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onTryDemo}
                  disabled={demoLoading}
                  data-testid="header-try-demo"
                  className="hidden whitespace-nowrap sm:inline-flex"
                >
                  {demoLoading ? "Loading…" : "Try demo"}
                </Button>
              ) : null}
              <Link
                href="/workspace"
                data-testid="header-open-workspace"
                className="pr-pressable inline-flex min-h-[36px] items-center justify-center whitespace-nowrap rounded-full border border-ink bg-ink px-4 py-1.5 text-[13.5px] font-medium text-sheet no-underline"
              >
                {/* phones: the short label leaves room for the menu button */}
                <span className="sm:hidden">Workspace</span>
                <span className="hidden sm:inline">Open Workspace</span>
              </Link>
              <button
                ref={menuButtonRef}
                type="button"
                aria-expanded={menuOpen}
                aria-controls="landing-mobile-menu"
                aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                onClick={() => setMenuOpen((open) => !open)}
                className="pr-pressable pr-hover-surface pr-hover-ink inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-rule bg-paper text-graphite hover:text-ink cursor-pointer lg:hidden"
              >
                {menuOpen ? (
                  <X className="h-[16px] w-[16px]" strokeWidth={1.6} aria-hidden="true" />
                ) : (
                  <Menu className="h-[16px] w-[16px]" strokeWidth={1.6} aria-hidden="true" />
                )}
              </button>
            </>
          ) : null}
        </div>
      </div>

      {isLanding ? (
        <nav
          id="landing-mobile-menu"
          aria-label="Primary"
          hidden={!menuOpen}
          className="workpaper-container border-t border-rule pb-3 pt-2 lg:hidden"
        >
          <ul className="flex flex-col">
            {LANDING_LINKS.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="pr-hover-surface flex min-h-[44px] items-center rounded-[10px] px-3 text-[15px] font-medium text-graphite hover:text-ink no-underline"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
          {onTryDemo ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setMenuOpen(false);
                onTryDemo();
              }}
              disabled={demoLoading}
              className="mt-2 w-full sm:hidden"
            >
              {demoLoading ? "Loading…" : "Try demo"}
            </Button>
          ) : null}
        </nav>
      ) : null}
    </header>
  );
}
