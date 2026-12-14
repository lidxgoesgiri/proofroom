import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MotionPreferencesProvider } from "@/lib/motion/use-motion-mode";
import { ReportWorkspace, safeFence } from "@/features/report/report-workspace";
import { triggerDownload } from "@/lib/api/client";
import { saveExportResult, saveRun } from "@/lib/store/run-store";
import type { ExportResult, RunResult } from "@/lib/api/types";

const nav = vi.hoisted(() => ({ params: new URLSearchParams(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => nav.params,
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
}));
vi.mock("@/lib/api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/client")>()),
  triggerDownload: vi.fn(),
}));

const run = {
  run_id: "run_rep01",
  conflicts: [
    { id: "C-01", severity: "critical", unit: "EUR/year" },
    { id: "C-02", severity: "critical", unit: "EUR" },
    { id: "C-03", severity: "warning", unit: "months" },
    { id: "C-04", severity: "warning", unit: "%" },
  ],
  facts: [],
  not_checked: ["Bank statements", "Unconverted BSA AIR in cap_table.csv row 6"],
  usage: { mode: "recorded", model: null, llm_calls: 0, tokens: 0, quotes_checked: 0, quotes_rejected: 0, duration_ms: 1 },
} as unknown as RunResult;

const evidence = { document: "Stripe export, Oct 2026", kind: "accounting" as const };
const report: ExportResult = {
  fact_sheet_md: "# Fact sheet\n| Fact | Value |\n",
  fact_sheet: [],
  readiness_report_md: "# Data room readiness report\n",
  fix_list: [
    { doc: "deck.md", location: "Slide 3", fact: "arr", current: 380000, should_be: 504000, note: "Replace", conflict_id: "C-01" },
    { doc: "deck.md", location: "Slide 6", fact: "cash", current: 1, should_be: 2, note: "Replace", conflict_id: "C-02" },
  ],
  fix_list_csv: "doc,location\ndeck.md,Slide 3\n",
  decision_log: [
    { conflict_id: "C-01", rule: "ARR_VS_MRR", severity: "critical", fact: "arr", as_of: "2026-10", type: "choose_value", value: 504000, chosen_fact: "b", definitions: null, evidence, reason: null, decided_at: "2026-12-14T09:00:00Z" },
    { conflict_id: "C-02", rule: "SAME_FACT_DIFF", severity: "critical", fact: "cash", as_of: "2026-10", type: "choose_value", value: 2, chosen_fact: "c", definitions: null, evidence, reason: null, decided_at: "2026-12-14T09:01:00Z" },
    { conflict_id: "C-03", rule: "STALE_FACT", severity: "warning", fact: "runway_months", as_of: "2026-11", type: "defer", value: null, chosen_fact: null, definitions: null, evidence: null, reason: "Next deck", decided_at: "2026-12-14T09:02:00Z" },
  ],
};

describe("ReportWorkspace export pack", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false, media: query, onchange: null,
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      })),
    });
    window.sessionStorage.clear();
    act(() => {
      saveRun(run);
      saveExportResult(report);
    });
  });

  const view = () =>
    render(
      <MotionPreferencesProvider>
        <ReportWorkspace />
      </MotionPreferencesProvider>,
    );

  it("summarises due-diligence readiness from the export, without inventing a score", () => {
    view();
    const summary = screen.getByRole("region", { name: /Due diligence readiness/i });
    expect(summary).toHaveTextContent(/2\s*of\s*2\s*critical conflicts decided with evidence/i);
    expect(summary).toHaveTextContent(/2\s*document fixes before sharing/i);
    expect(summary).toHaveTextContent(/1\s*evidence document to attach/i);
    expect(summary).toHaveTextContent(/1 deferred.*1 open/i);
    expect(summary).toHaveTextContent(/2\s*areas not checked/i);
  });

  it("copies the fact sheet as Markdown and downloads the whole pack in one file", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    view();

    fireEvent.click(screen.getByRole("button", { name: /Copy fact sheet/i }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(report.fact_sheet_md));
    expect(await screen.findByText(/Copied/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Download full pack/i }));
    const [content, name] = vi.mocked(triggerDownload).mock.calls.at(-1)!;
    expect(name).toBe("proofroom-data-room-pack-run_rep01.md");
    for (const part of [report.fact_sheet_md, report.readiness_report_md, report.fix_list_csv, '"conflict_id": "C-03"']) {
      expect(content).toContain(part.trim());
    }
  });

  it("keeps a code fence typed in a founder note from closing the pack's code blocks early", () => {
    expect(safeFence("no backticks")).toBe("```");
    expect(safeFence("a ``` b ```` c")).toBe("`````");
    const note = "```\n<script>alert(2)</script>";
    act(() => saveExportResult({ ...report, decision_log: [{ ...report.decision_log[2], reason: note }] }));
    view();

    fireEvent.click(screen.getByRole("button", { name: /Download full pack/i }));
    const [content] = vi.mocked(triggerDownload).mock.calls.at(-1)!;
    const json = content.slice(content.indexOf("# Decision log (JSON)"));
    expect(json).toMatch(/^````json$/m);
    expect(json.trimEnd().endsWith("\n````")).toBe(true);
    expect(JSON.parse(json.split("\n").slice(3, -2).join("\n"))[0].reason).toBe(note); // the JSON stays as typed
  });

  it("shows the export toast once, then drops ?exported=1 so a reload does not show it again", () => {
    nav.params = new URLSearchParams("exported=1");
    view();
    expect(screen.getByRole("status")).toHaveTextContent("Exported");
    expect(nav.replace).toHaveBeenCalledWith("/report", { scroll: false });
    nav.params = new URLSearchParams();
  });
});
