import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MotionPreferencesProvider } from "@/lib/motion/use-motion-mode";
import { CapabilitiesBento } from "@/features/landing/capabilities-bento";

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

describe("CapabilitiesBento", () => {
  beforeEach(() => {
    setupMatchMedia();
  });

  it("counts verified quotes across the whole run, not on one slide", () => {
    render(
      <MotionPreferencesProvider>
        <CapabilitiesBento />
      </MotionPreferencesProvider>,
    );

    // The recorded demo run verified 43 of 43 quotes; same wording as the audit walkthrough.
    expect(screen.getByText("43 / 43 run quotes verified")).toBeInTheDocument();
  });
});
