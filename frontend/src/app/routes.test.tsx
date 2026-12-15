import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import NotFound, { metadata as notFoundMetadata } from "@/app/not-found";
import { metadata as reportMetadata } from "@/app/report/page";
import { metadata as reviewMetadata } from "@/app/review/page";
import { MotionPreferencesProvider } from "@/lib/motion/use-motion-mode";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("route titles and the 404 page", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false, media: query, onchange: null,
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      })),
    });
  });

  it("gives /review, /report and the 404 page their own titles", () => {
    expect(reviewMetadata.title).toBe("Review — Proofroom");
    expect(reportMetadata.title).toBe("Report — Proofroom");
    expect(notFoundMetadata.title).toBe("Page not found — Proofroom");
  });

  it("explains a missing page and offers the way back", () => {
    render(
      <MotionPreferencesProvider>
        <NotFound />
      </MotionPreferencesProvider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Open Workspace" })).toHaveAttribute("href", "/workspace");
  });
});
