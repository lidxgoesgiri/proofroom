import { act, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MotionPreferencesProvider } from "@/lib/motion/use-motion-mode";
import { ReviewWorkspace } from "@/features/review/review-workspace";
import { saveRun } from "@/lib/store/run-store";
import type { RunResult } from "@/lib/api/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/client")>()),
  runDemoDataRoom: vi.fn(() => new Promise(() => {})), // the live run never answers in this test
  previewDecision: vi.fn(() => new Promise(() => {})),
}));

const recorded: RunResult = {
  run_id: "run_rec01",
  created_at: "2026-12-14T09:00:00+00:00",
  expires_at: "2026-12-15T09:00:00+00:00",
  rules_version: "1.0.0",
  extractor_version: "2.2.0",
  facts: [],
  conflicts: [
    {
      id: "C-01",
      rule: "ARR_VS_MRR",
      severity: "critical",
      fact: "arr",
      unit: "EUR/year",
      as_of: "2026-10",
      facts: ["a", "b"],
      options: [
        { fact_id: "a", doc: "deck.md", location: "Slide 3", quote: "€380k ARR", value: 380000, derived: false, formula: null },
        { fact_id: "b", doc: "updates/2026-10.md", location: "Line 5", quote: "ARR €504k", value: 504000, derived: false, formula: null },
      ],
      detail: "€380,000 vs €504,000",
    },
  ],
  not_checked: ["Bank statements"],
  usage: { mode: "recorded", model: "demo-model", llm_calls: 2, tokens: 4000, quotes_checked: 2, quotes_rejected: 0, duration_ms: 10 },
  signature: "sig",
};

describe("ReviewWorkspace live run", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false, media: query, onchange: null,
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      })),
    });
    window.sessionStorage.clear();
    act(() => saveRun(recorded));
  });

  it("shows the honest waiting panel with elapsed time while Run live reads the demo files", async () => {
    const user = userEvent.setup();
    render(
      <MotionPreferencesProvider>
        <ReviewWorkspace />
      </MotionPreferencesProvider>,
    );

    await user.click(screen.getByRole("button", { name: /^Run live$/i }));
    expect(await screen.findByText(/Reading 4 files, 0:00/i)).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});

describe("ReviewWorkspace keyboard", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false, media: query, onchange: null,
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      })),
    });
    window.sessionStorage.clear();
    const second = { ...recorded.conflicts[0], id: "C-02", fact: "mrr", unit: "EUR/month" };
    act(() => saveRun({ ...recorded, conflicts: [recorded.conflicts[0], second] }));
  });

  it("takes Alt+arrow from a focused radio instead of letting the browser go Back", () => {
    render(
      <MotionPreferencesProvider>
        <ReviewWorkspace />
      </MotionPreferencesProvider>,
    );
    const radio = screen.getAllByRole("radio")[0];
    radio.focus();
    const event = createEvent.keyDown(radio, { key: "ArrowRight", altKey: true });
    fireEvent(radio, event);
    expect(event.defaultPrevented).toBe(true);
    expect(screen.getByText(/Inspecting 2 of 2/)).toBeInTheDocument();
  });

  it("exposes the Conflicts / Facts switch as a labelled group of pressed buttons", async () => {
    const user = userEvent.setup();
    render(
      <MotionPreferencesProvider>
        <ReviewWorkspace />
      </MotionPreferencesProvider>,
    );
    const group = screen.getByRole("group", { name: "Review view" });
    const conflicts = within(group).getByRole("button", { name: /Conflicts/ });
    const facts = within(group).getByRole("button", { name: /Facts/ });
    expect(conflicts).toHaveAttribute("aria-pressed", "true");
    expect(facts).toHaveAttribute("aria-pressed", "false");
    await user.click(facts);
    expect(facts).toHaveAttribute("aria-pressed", "true");
    expect(conflicts).toHaveAttribute("aria-pressed", "false");
  });
});
