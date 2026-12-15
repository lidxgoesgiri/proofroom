import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MotionPreferencesProvider } from "@/lib/motion/use-motion-mode";
import { ConflictCard, parseFounderNumber } from "@/features/review/conflict-card";
import { ApiProblemError, previewDecision } from "@/lib/api/client";
import type { Conflict, Decision, RunResult } from "@/lib/api/types";

vi.mock("@/lib/api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/client")>()),
  previewDecision: vi.fn().mockResolvedValue({
    resolved_value: 504000,
    affected_facts: [],
    documents_to_fix: [
      {
        doc: "deck.md",
        location: "Slide 3",
        fact: "arr",
        current: 380000,
        should_be: 504000,
        note: "Replace €380,000 with €504,000",
        conflict_id: "C-06",
      },
    ],
  }),
}));

const mockConflict: Conflict = {
  id: "C-06",
  rule: "ARR_VS_MRR",
  severity: "critical",
  fact: "arr",
  unit: "EUR/year",
  as_of: "2026-10",
  facts: ["deck.md#slide-3:arr", "updates/2026-10.md#line-5:arr"],
  options: [
    {
      fact_id: "deck.md#slide-3:arr",
      doc: "deck.md",
      location: "Slide 3",
      quote: "€380k ARR",
      value: 380000,
      derived: false,
      formula: null,
    },
    {
      fact_id: "updates/2026-10.md#line-5:arr",
      doc: "updates/2026-10.md",
      location: "Line 5",
      quote: "ARR run-rate €504k",
      value: 504000,
      derived: false,
      formula: null,
    },
  ],
  detail: "€380,000 (deck.md, Slide 3) vs €504,000 (updates/2026-10.md, Line 5)",
};

const mockRun: RunResult = {
  run_id: "run_test01",
  created_at: "2026-12-11T09:00:00+00:00",
  expires_at: "2026-12-12T09:00:00+00:00",
  rules_version: "1.0.0",
  extractor_version: "2.0.0",
  facts: [],
  conflicts: [mockConflict],
  not_checked: ["Bank statements"],
  usage: {
    mode: "recorded",
    model: null,
    llm_calls: 0,
    tokens: 0,
    quotes_checked: 2,
    quotes_rejected: 0,
    duration_ms: 12,
  },
  signature: "sig_test",
};

function setupMatchMedia() {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("ConflictCard human checkpoint (UI-06)", () => {
  beforeEach(() => {
    setupMatchMedia();
  });

  it("renders with zero preselected radio options", () => {
    render(
      <MotionPreferencesProvider>
        <ConflictCard
          run={mockRun}
          conflict={mockConflict}
          isOpen
          onToggleOpen={() => {}}
          onDecide={() => {}}
        />
      </MotionPreferencesProvider>,
    );

    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    expect(radios.length).toBeGreaterThanOrEqual(4);
    for (const radio of radios) {
      expect(radio.checked).toBe(false);
    }
    // Critical conflicts must not offer a defer option
    expect(screen.queryByText(/Defer this warning/i)).not.toBeInTheDocument();
  });

  it("requires supporting evidence before deciding and focuses the evidence input", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();

    render(
      <MotionPreferencesProvider>
        <ConflictCard
          run={mockRun}
          conflict={mockConflict}
          isOpen
          onToggleOpen={() => {}}
          onDecide={onDecide}
        />
      </MotionPreferencesProvider>,
    );

    const radios = screen.getAllByRole("radio");
    await user.click(radios[1]); // Select €504,000 option
    await user.click(screen.getByRole("button", { name: /^Decide$/i }));

    expect(onDecide).not.toHaveBeenCalled();
    expect(screen.getByText("Add evidence to decide.")).toBeInTheDocument();

    const evidenceInput = screen.getByLabelText(/Supporting evidence/i);
    expect(evidenceInput).toHaveAttribute("aria-invalid", "true");
    expect(evidenceInput).toHaveFocus();
  });

  it("requires the founder to choose an evidence type: nothing is preselected", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();

    render(
      <MotionPreferencesProvider>
        <ConflictCard
          run={mockRun}
          conflict={mockConflict}
          isOpen
          onToggleOpen={() => {}}
          onDecide={onDecide}
        />
      </MotionPreferencesProvider>,
    );

    const kind = screen.getByLabelText(/Evidence type/i);
    expect(kind).toHaveValue("");

    await user.click(screen.getAllByRole("radio")[1]);
    await user.type(screen.getByLabelText(/Supporting evidence/i), "Share register, 30 Nov 2026");
    await user.click(screen.getByRole("button", { name: /^Decide$/i }));

    expect(onDecide).not.toHaveBeenCalled();
    expect(screen.getByText("Choose the evidence type.")).toBeInTheDocument();
    expect(kind).toHaveAttribute("aria-invalid", "true");
    expect(kind).toHaveFocus();
  });

  it("submits a complete decision once an option and evidence are provided", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();

    render(
      <MotionPreferencesProvider>
        <ConflictCard
          run={mockRun}
          conflict={mockConflict}
          isOpen
          onToggleOpen={() => {}}
          onDecide={onDecide}
        />
      </MotionPreferencesProvider>,
    );

    const radios = screen.getAllByRole("radio");
    await user.click(radios[1]);

    const evidenceInput = screen.getByLabelText(/Supporting evidence/i);
    await user.type(evidenceInput, "Stripe billing export, Oct 2026");
    await user.selectOptions(screen.getByLabelText(/Evidence type/i), "accounting");

    await user.click(screen.getByRole("button", { name: /^Decide$/i }));

    expect(onDecide).toHaveBeenCalledTimes(1);
    expect(onDecide.mock.calls[0][0]).toMatchObject({
      conflict_id: "C-06",
      type: "choose_value",
      chosen_fact: "updates/2026-10.md#line-5:arr",
      value: 504000,
      evidence: {
        document: "Stripe billing export, Oct 2026",
        kind: "accounting",
      },
    });
  });

  it("allows deferring a warning only with a written reason", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    const warningConflict: Conflict = {
      ...mockConflict,
      id: "C-12",
      rule: "STALE_FACT",
      severity: "warning",
    };

    render(
      <MotionPreferencesProvider>
        <ConflictCard
          run={mockRun}
          conflict={warningConflict}
          isOpen
          onToggleOpen={() => {}}
          onDecide={onDecide}
        />
      </MotionPreferencesProvider>,
    );

    await user.click(screen.getByLabelText(/Defer this warning/i));
    await user.click(screen.getByRole("button", { name: /^Decide$/i }));
    expect(onDecide).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Add a written reason to defer this warning/i),
    ).toBeInTheDocument();

    await user.type(
      screen.getByLabelText(/Reason for deferring/i),
      "Deck update scheduled after board call",
    );
    await user.click(screen.getByRole("button", { name: /^Decide$/i }));
    expect(onDecide).toHaveBeenCalledWith(
      expect.objectContaining({
        conflict_id: "C-12",
        type: "defer",
        reason: "Deck update scheduled after board call",
        evidence: null,
      }),
    );
  });

  it("shows why the server rejected this decision at export", () => {
    const why = "C-06 and C-02 give deck.md (Slide 3) different values: €504,000 vs €435,600.";
    render(
      <MotionPreferencesProvider>
        <ConflictCard
          run={mockRun}
          conflict={mockConflict}
          isOpen
          onToggleOpen={() => {}}
          onDecide={() => {}}
          serverMessages={[why]}
        />
      </MotionPreferencesProvider>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(why);
  });

  it("says when the impact preview fails instead of hiding it", async () => {
    const user = userEvent.setup();
    vi.mocked(previewDecision).mockRejectedValueOnce(
      new ApiProblemError({
        type: "/problems/run-expired",
        title: "Run expired",
        status: 400,
        detail: "This run is older than 24 hours. Start a new check.",
      }),
    );

    render(
      <MotionPreferencesProvider>
        <ConflictCard
          run={mockRun}
          conflict={mockConflict}
          isOpen
          onToggleOpen={() => {}}
          onDecide={() => {}}
        />
      </MotionPreferencesProvider>,
    );

    await user.click(screen.getAllByRole("radio")[1]);
    expect(await screen.findByText(/Impact preview unavailable: This run is older than 24 hours/i)).toBeInTheDocument();
  });

  it("restores a draft the founder left on this card and reports new input", async () => {
    const user = userEvent.setup();
    const onDraftChange = vi.fn();

    render(
      <MotionPreferencesProvider>
        <ConflictCard
          run={mockRun}
          conflict={mockConflict}
          isOpen
          onToggleOpen={() => {}}
          onDecide={() => {}}
          draft={{
            selection: { kind: "option", index: 1, option: mockConflict.options[1] },
            enteredValue: "",
            definitions: {},
            evidenceDoc: "Stripe export, Oct 2026",
            evidenceKind: "",
            reason: "",
          }}
          onDraftChange={onDraftChange}
        />
      </MotionPreferencesProvider>,
    );

    expect((screen.getAllByRole("radio")[1] as HTMLInputElement).checked).toBe(true);
    expect(screen.getByLabelText(/Supporting evidence/i)).toHaveValue("Stripe export, Oct 2026");
    await user.selectOptions(screen.getByLabelText(/Evidence type/i), "accounting");
    expect(onDraftChange).toHaveBeenLastCalledWith(expect.objectContaining({ evidenceKind: "accounting" }));
  });

  it("parses French decimal comma (8,5 -> 8.5) in Enter another value", async () => {
    expect([" 42 000 ", "42\u202f000", "42,000", "8,5", "42.5", "1.234,5", "1,234.5", "-5"].map(parseFounderNumber))
      .toEqual([42000, 42000, 42000, 8.5, 42.5, 1234.5, 1234.5, -5]);
    expect(["", "abc", "4,2,1"].map(parseFounderNumber)).toEqual([null, null, null]);

    const user = userEvent.setup();
    const onDecide = vi.fn();
    render(
      <MotionPreferencesProvider>
        <ConflictCard run={mockRun} conflict={mockConflict} isOpen onToggleOpen={() => {}} onDecide={onDecide} />
      </MotionPreferencesProvider>,
    );

    await user.click(screen.getByLabelText(/Enter another value/i));
    await user.type(screen.getByLabelText(/Custom value/i), "8,5");
    await user.type(screen.getByLabelText(/Supporting evidence/i), "Board pack, Oct 2026");
    await user.selectOptions(screen.getByLabelText(/Evidence type/i), "other");
    await user.click(screen.getByRole("button", { name: /^Decide$/i }));

    expect(onDecide).toHaveBeenCalledWith(expect.objectContaining({ type: "enter_value", value: 8.5 }));
  });

  it("shows recent evidence chips authored by the founder and fills document+kind only when clicked (never preselected)", async () => {
    const user = userEvent.setup();
    render(
      <MotionPreferencesProvider>
        <ConflictCard
          run={mockRun}
          conflict={mockConflict}
          isOpen
          onToggleOpen={() => {}}
          onDecide={() => {}}
          recentEvidence={[{ document: "Stripe export, Oct 2026", kind: "accounting" }]}
        />
      </MotionPreferencesProvider>,
    );

    const evidence = screen.getByLabelText(/Supporting evidence/i);
    const kind = screen.getByLabelText(/Evidence type/i);
    expect(evidence).toHaveValue("");
    expect(kind).toHaveValue("");

    await user.click(screen.getByRole("button", { name: /Stripe export, Oct 2026/i }));
    expect(evidence).toHaveValue("Stripe export, Oct 2026");
    expect(kind).toHaveValue("accounting");
  });

  it("passes active session decisions to previewDecision", async () => {
    const user = userEvent.setup();
    const other: Decision = {
      conflict_id: "C-03",
      type: "choose_value",
      chosen_fact: "financial_model.csv#2026-10:net_burn",
      value: 60000,
      evidence: { document: "Bank statement, Oct 2026", kind: "bank" },
    };
    vi.mocked(previewDecision).mockClear();
    render(
      <MotionPreferencesProvider>
        <ConflictCard
          run={mockRun}
          conflict={mockConflict}
          isOpen
          onToggleOpen={() => {}}
          onDecide={() => {}}
          allDecisions={[other]}
        />
      </MotionPreferencesProvider>,
    );

    await user.click(screen.getAllByRole("radio")[1]);
    await vi.waitFor(() => expect(previewDecision).toHaveBeenCalled());
    expect(vi.mocked(previewDecision).mock.calls.at(-1)).toEqual([
      mockRun,
      expect.objectContaining({ conflict_id: "C-06", value: 504000 }),
      [other],
      expect.any(AbortSignal),
    ]);
  });

  it("previews once per real change, not again when only this card's own decision or evidence changes", async () => {
    const user = userEvent.setup();
    const other: Decision = {
      conflict_id: "C-03",
      type: "choose_value",
      chosen_fact: "financial_model.csv#2026-10:net_burn",
      value: 60000,
      evidence: { document: "Bank statement, Oct 2026", kind: "bank" },
    };
    vi.mocked(previewDecision).mockClear();
    const card = (decisions: Decision[]) => (
      <MotionPreferencesProvider>
        <ConflictCard
          run={mockRun}
          conflict={mockConflict}
          isOpen
          onToggleOpen={() => {}}
          onDecide={() => {}}
          allDecisions={decisions}
        />
      </MotionPreferencesProvider>
    );
    const { rerender } = render(card([other]));
    await user.click(screen.getAllByRole("radio")[1]);
    await vi.waitFor(() => expect(previewDecision).toHaveBeenCalledTimes(1));

    const own: Decision = { conflict_id: "C-06", type: "choose_value", chosen_fact: "x", value: 504000 };
    rerender(card([other, own])); // deciding this card adds its own decision to the list
    rerender(card([{ ...other, evidence: { document: "Qonto statement", kind: "bank" } }, own]));
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(previewDecision).toHaveBeenCalledTimes(1);

    rerender(card([{ ...other, value: 62000 }, own])); // another card's value changed: derived facts change
    await vi.waitFor(() => expect(previewDecision).toHaveBeenCalledTimes(2));
  });

  it("aborts a preview still in flight when the card closes", async () => {
    const user = userEvent.setup();
    vi.mocked(previewDecision).mockClear();
    vi.mocked(previewDecision).mockImplementationOnce(() => new Promise(() => {}));
    const { unmount } = render(
      <MotionPreferencesProvider>
        <ConflictCard run={mockRun} conflict={mockConflict} isOpen onToggleOpen={() => {}} onDecide={() => {}} />
      </MotionPreferencesProvider>,
    );
    await user.click(screen.getAllByRole("radio")[1]);
    await vi.waitFor(() => expect(previewDecision).toHaveBeenCalledTimes(1));
    const signal = vi.mocked(previewDecision).mock.calls[0][3] as AbortSignal;
    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
  });

  it("warns in the impact preview when the choice disagrees with an earlier decision", async () => {
    const user = userEvent.setup();
    const onClashesChange = vi.fn();
    const message = "C-06 and C-02 give deck.md (Slide 3) different values: €504,000 vs €435,600.";
    vi.mocked(previewDecision).mockResolvedValueOnce({
      resolved_value: 504000,
      affected_facts: [],
      documents_to_fix: [],
      clashes: [{ conflict_ids: ["C-06", "C-02"], doc: "deck.md", location: "Slide 3", fact: "arr", message }],
    });
    render(
      <MotionPreferencesProvider>
        <ConflictCard
          run={mockRun}
          conflict={mockConflict}
          isOpen
          onToggleOpen={() => {}}
          onDecide={() => {}}
          onClashesChange={onClashesChange}
        />
      </MotionPreferencesProvider>,
    );

    await user.click(screen.getAllByRole("radio")[1]);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Decision conflict");
    expect(alert).toHaveTextContent(message);
    // the report to the queue runs in an effect after the alert is painted
    await vi.waitFor(() => expect(onClashesChange).toHaveBeenLastCalledWith(["C-06", "C-02"]));
  });

  it("suggests a value in the card's own unit and shows the unit beside the field", async () => {
    const user = userEvent.setup();
    const ownership: Conflict = { ...mockConflict, fact: "founder_ownership", unit: "%" };
    const { unmount } = render(
      <MotionPreferencesProvider>
        <ConflictCard run={mockRun} conflict={ownership} isOpen onToggleOpen={() => {}} onDecide={() => {}} />
      </MotionPreferencesProvider>,
    );
    await user.click(screen.getByLabelText(/Enter another value/i));
    expect(screen.getByLabelText(/Custom value/i)).toHaveAttribute("placeholder", "66.7");
    expect(screen.getByTestId("custom-value-unit")).toHaveTextContent("%");
    unmount();

    const shares: Conflict = { ...mockConflict, fact: "fully_diluted_shares", unit: "shares" };
    render(
      <MotionPreferencesProvider>
        <ConflictCard run={mockRun} conflict={shares} isOpen onToggleOpen={() => {}} onDecide={() => {}} />
      </MotionPreferencesProvider>,
    );
    await user.click(screen.getByLabelText(/Enter another value/i));
    expect(screen.getByLabelText(/Custom value/i)).toHaveAttribute("placeholder", "12000000");
    expect(screen.getByTestId("custom-value-unit")).toHaveTextContent("shares");
  });

  it("says what is selected instead of No default selected, then Decided", async () => {
    const user = userEvent.setup();
    function Decidable() {
      const [decision, setDecision] = useState<Decision | undefined>();
      return (
        <ConflictCard
          run={mockRun}
          conflict={mockConflict}
          decision={decision}
          isOpen
          onToggleOpen={() => {}}
          onDecide={setDecision}
        />
      );
    }
    render(
      <MotionPreferencesProvider>
        <Decidable />
      </MotionPreferencesProvider>,
    );

    const state = screen.getByTestId("selection-state");
    expect(state).toHaveTextContent("No default selected");
    await user.click(screen.getAllByRole("radio")[1]);
    expect(state).toHaveTextContent("Selected: €504,000");
    await user.type(screen.getByLabelText(/Supporting evidence/i), "Stripe billing export, Oct 2026");
    await user.selectOptions(screen.getByLabelText(/Evidence type/i), "accounting");
    await user.click(screen.getByRole("button", { name: /^Decide$/i }));
    expect(screen.getByTestId("selection-state")).toHaveTextContent("Decided");
  });

  it("shows a cap table ratio as the formula it was computed with, not as a verbatim quote", () => {
    const formula = "Founder shares divided by fully diluted shares";
    const ownership: Conflict = {
      ...mockConflict,
      fact: "founder_ownership",
      unit: "%",
      options: [
        {
          fact_id: "cap_table.csv#sum:founder_ownership",
          doc: "cap_table.csv",
          location: "cap_table.csv!D2:D7 (founder rows / total)",
          quote: formula,
          value: 66.666667,
          derived: false,
          formula,
        },
        { ...mockConflict.options[0], quote: "Founders hold 66.7%", value: 66.7 },
      ],
    };
    render(
      <MotionPreferencesProvider>
        <ConflictCard run={mockRun} conflict={ownership} isOpen onToggleOpen={() => {}} onDecide={() => {}} />
      </MotionPreferencesProvider>,
    );

    expect(screen.getByText(`Computed from cap_table.csv: ${formula}`)).toBeInTheDocument();
    expect(screen.queryByText(`“${formula}”`)).not.toBeInTheDocument();
    expect(screen.getByText("“Founders hold 66.7%”")).toBeInTheDocument();
  });

  it("rejects an impossible percentage with a specific message and never previews it", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    const ownership: Conflict = {
      ...mockConflict,
      id: "C-01",
      rule: "SAME_FACT_DIFF",
      fact: "founder_ownership",
      unit: "%",
      as_of: null,
      options: [
        { ...mockConflict.options[0], fact_id: "cap_table.csv#sum:founder_ownership", value: 66.666667 },
        { ...mockConflict.options[1], fact_id: "updates/2026-11.md#2026-11:l13:founder_ownership", value: 68 },
      ],
    };
    vi.mocked(previewDecision).mockClear();
    render(
      <MotionPreferencesProvider>
        <ConflictCard run={mockRun} conflict={ownership} isOpen onToggleOpen={() => {}} onDecide={onDecide} />
      </MotionPreferencesProvider>,
    );

    await user.click(screen.getByLabelText(/Enter another value/i));
    await user.type(screen.getByLabelText(/Custom value/i), "-5");
    await user.type(screen.getByLabelText(/Supporting evidence/i), "Share register, 30 Nov 2026");
    await user.selectOptions(screen.getByLabelText(/Evidence type/i), "legal");
    await user.click(screen.getByRole("button", { name: /^Decide$/i }));

    expect(onDecide).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Percentage must be between 0 and 100");
    expect(screen.getByLabelText(/Custom value/i)).toHaveFocus();
    await new Promise((resolve) => setTimeout(resolve, 400)); // past the 260 ms preview debounce
    expect(previewDecision).not.toHaveBeenCalled();
  });
});
