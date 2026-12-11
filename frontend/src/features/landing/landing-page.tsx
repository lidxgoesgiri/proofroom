"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiProblemError, loadRecordedDemo } from "@/lib/api/client";
import { LandingLenisProvider } from "@/lib/motion/lenis";
import { confirmNewRun, saveRun } from "@/lib/store/run-store";
import { ScrollProgressBar } from "@/components/scroll-progress-bar";
import { SiteNavbar } from "@/components/site-navbar";
import { AuditScrubSection } from "@/features/landing/audit-scrub-section";
import { CapabilitiesBento } from "@/features/landing/capabilities-bento";
import { HeroSection } from "@/features/landing/hero-section";
import { RulesAndCtaSection } from "@/features/landing/rules-section";

/**
 * Editorial Marketing & Live Product Showcase (`/`).
 * File upload forms live exclusively on `/workspace` (and `/upload`).
 */
export function LandingPage() {
  const router = useRouter();
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  const handleTryDemo = useCallback(async () => {
    if (!confirmNewRun()) return;
    setDemoError(null);
    setDemoLoading(true);
    try {
      const run = await loadRecordedDemo();
      saveRun(run);
      router.push("/review");
    } catch (err) {
      const msg =
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Could not reach the Proofroom API. Try again in a moment.";
      setDemoError(msg);
    } finally {
      setDemoLoading(false);
    }
  }, [router]);

  return (
    <LandingLenisProvider>
      <div className="flex flex-1 flex-col bg-sheet text-ink">
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>

        <SiteNavbar
          context="landing"
          onTryDemo={handleTryDemo}
          demoLoading={demoLoading}
        />
        <ScrollProgressBar />

        {demoError ? (
          <div role="alert" className="border-b border-redline/30 bg-redline-tint py-3">
            <div className="workpaper-container flex flex-wrap items-center justify-between gap-2 text-[14px] text-ink">
              <p>
                <strong className="text-redline">Demo unavailable:</strong> {demoError}
              </p>
              <button
                type="button"
                onClick={() => setDemoError(null)}
                className="text-[13px] font-medium text-ink underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        <main id="main-content" className="flex-1">
          <HeroSection onTryDemo={handleTryDemo} demoLoading={demoLoading} />
          <AuditScrubSection />
          <CapabilitiesBento />
          <RulesAndCtaSection onTryDemo={handleTryDemo} demoLoading={demoLoading} />
        </main>
      </div>
    </LandingLenisProvider>
  );
}
