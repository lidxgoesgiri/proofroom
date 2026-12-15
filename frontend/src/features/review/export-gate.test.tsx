import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ExportGate } from "@/features/review/export-gate";
import type { CheckpointProblem } from "@/lib/api/types";

const deck = "C-07 and C-03 give deck.md (Slide 6) different values: 14.0 months vs 10.9 months.";
const update = "C-07 and C-03 give updates/2026-10.md (Line 9) different values: 14.0 months vs 10.9 months.";
const disagree: CheckpointProblem = {
  type: "/problems/checkpoint-incomplete",
  title: "Decisions disagree",
  status: 422,
  detail: `${deck} Change one of these decisions, then export. 1 more figure(s) have the same problem.`,
  undecided_critical: [],
  missing_evidence: [],
  invalid_decisions: [
    { conflict_id: "C-07", messages: [deck, update] },
    { conflict_id: "C-03", messages: [deck, update] },
  ],
};

describe("ExportGate", () => {
  it("lists every rejected decision, not only the first, with a way to open its card", async () => {
    const user = userEvent.setup();
    const onSelectConflict = vi.fn();
    render(
      <ExportGate
        criticalTotal={10}
        criticalLeft={0}
        warningsTotal={12}
        warningsDecided={0}
        exporting={false}
        gateProblem={disagree}
        hasClashes
        onExport={() => {}}
        onSelectConflict={onSelectConflict}
      />,
    );

    expect(screen.getAllByText(update, { exact: false })).toHaveLength(2); // the detail only names the first figure
    expect(screen.getByText(/Resolve disagreeing decisions before export/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Go to C-03" }));
    expect(onSelectConflict).toHaveBeenCalledWith("C-03");
    await user.click(screen.getByRole("button", { name: "Go to C-07" }));
    expect(onSelectConflict).toHaveBeenLastCalledWith("C-07");
  });

  it("marks the Export button busy and disabled while the export runs", () => {
    render(
      <ExportGate
        criticalTotal={10}
        criticalLeft={0}
        warningsTotal={12}
        warningsDecided={0}
        exporting
        gateProblem={null}
        onExport={() => {}}
      />,
    );
    const button = screen.getByTestId("export-button");
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });
});
