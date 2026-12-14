import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("moves between trace cases with the arrow keys, like a WAI-ARIA tablist", async () => {
    const user = userEvent.setup();
    render(
      <MotionPreferencesProvider>
        <AuditScrubSection />
      </MotionPreferencesProvider>,
    );

    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    const panel = screen.getByRole("tabpanel");
    expect(tabs[0]).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveAttribute("aria-labelledby", tabs[0].id);

    tabs[0].focus();
    await user.keyboard("{ArrowRight}");
    expect(tabs[1]).toHaveFocus();
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(tabs.map((t) => t.tabIndex)).toEqual([-1, 0, -1]);
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", tabs[1].id);

    await user.keyboard("{End}");
    expect(tabs[2]).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(tabs[0]).toHaveFocus(); // wraps around
    await user.keyboard("{ArrowLeft}");
    expect(tabs[2]).toHaveAttribute("aria-selected", "true");
  });
});
