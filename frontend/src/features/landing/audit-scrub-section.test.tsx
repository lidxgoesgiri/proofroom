import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MotionPreferencesProvider } from "@/lib/motion/use-motion-mode";
import { AuditScrubSection, varianceReadout } from "@/features/landing/audit-scrub-section";

// No media query matches: a phone or tablet with motion allowed, so the walkthrough is not pinned.
function setupMatchMedia() {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("AuditScrubSection without the pinned desktop timeline", () => {
  beforeEach(() => {
    setupMatchMedia();
  });

  it("shows the real variance and quote count, never a half-animated value", () => {
    render(
      <MotionPreferencesProvider>
        <AuditScrubSection />
      </MotionPreferencesProvider>,
    );

    // €380,000 vs 12 × €42,000 is a 24.6% variance; the recorded demo verified 43 of 43 quotes.
    expect(screen.getByText(/24\.6% variance/)).toBeInTheDocument();
    expect(screen.getByText("43 / 43 run quotes verified")).toBeInTheDocument();
  });

  it("claims no variance before the check has run", () => {
    const arr = { varianceTarget: 24.6, varianceSuffix: "%", toleranceLabel: "> 5% tolerance" };
    expect(varianceReadout(0, arr)).toBe("Awaiting check (> 5% tolerance)");
    expect(varianceReadout(0.5, arr)).toBe("12.3% variance (> 5% tolerance)");
    expect(varianceReadout(1, arr)).toBe("24.6% variance (> 5% tolerance)");
  });
});
