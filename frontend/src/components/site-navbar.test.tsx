import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SiteNavbar } from "@/components/site-navbar";
import { MotionPreferencesProvider } from "@/lib/motion/use-motion-mode";

describe("SiteNavbar landing menu (below 1024px)", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false, media: query, onchange: null,
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      })),
    });
  });

  it("opens the section links and Try demo, and closes on Escape or when a link is chosen", async () => {
    const user = userEvent.setup();
    const onTryDemo = vi.fn();
    render(
      <MotionPreferencesProvider>
        <SiteNavbar context="landing" onTryDemo={onTryDemo} />
      </MotionPreferencesProvider>,
    );

    const toggle = screen.getByRole("button", { name: "Open navigation menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "landing-mobile-menu");
    const menu = document.getElementById("landing-mobile-menu")!;
    expect(menu).not.toBeVisible();

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAccessibleName("Close navigation menu");
    expect(within(menu).getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Product",
      "Workflow",
      "Capabilities",
      "Audit rules",
    ]);
    expect(within(menu).getByRole("button", { name: "Try demo" })).toBeVisible();

    await user.keyboard("{Escape}");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
    expect(menu).not.toBeVisible();

    await user.click(toggle);
    await user.click(within(menu).getByRole("link", { name: "Workflow" }));
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await user.click(toggle);
    await user.click(within(menu).getByRole("button", { name: "Try demo" }));
    expect(onTryDemo).toHaveBeenCalledTimes(1);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });
});
