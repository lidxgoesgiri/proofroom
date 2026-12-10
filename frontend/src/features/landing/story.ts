import type { SourceCode } from "@/components/tickmarks";

export type ChapterId = "read" | "check" | "decide";

export interface SceneMeta {
  id: string;
  chapter: ChapterId;
  vhFactor: number;
  label: string;
  headline: string;
  marginNote: string;
}

/**
 * Scroll storyboard — 5 pinned scenes totaling 640vh
 * (80 + 160 + 160 + 160 + 80 = 640vh; 480vh for Read, Check, Decide).
 * Every figure matches backend/app/demo/data/ (Brindille SAS, Oct–Nov 2026).
 */
export const STORY_SCENES: Record<
  "dataRoom" | "aiReads" | "codeChecks" | "youDecide" | "export",
  SceneMeta
> = {
  dataRoom: {
    id: "scene-data-room",
    chapter: "read",
    vhFactor: 0.8,
    label: "Data room",
    headline: "Your data room: a deck, a cap table, a model and an investor update.",
    marginNote:
      "Four standard founder files. Cap table and financial model are parsed deterministically by code and never sent to an AI model.",
  },
  aiReads: {
    id: "scene-ai-reads",
    chapter: "read",
    vhFactor: 1.6,
    label: "AI reads",
    headline: "The model only reads. Every number comes with the exact sentence it came from.",
    marginNote:
      "Code checks that every quote appears verbatim in the source slide or line. Unverified extractions are rejected.",
  },
  codeChecks: {
    id: "scene-code-checks",
    chapter: "check",
    vhFactor: 1.6,
    label: "Code checks",
    headline: "Nine fixed rules compare the numbers. No model decides here.",
    marginNote:
      "Units, French number formats, and derived formulas (12 × MRR, cash ÷ net burn, cap table totals) are checked in Python code.",
  },
  youDecide: {
    id: "scene-you-decide",
    chapter: "decide",
    vhFactor: 1.6,
    label: "You decide",
    headline: "Nothing is preselected. You pick the true value and attach the evidence.",
    marginNote:
      "Only a founder decision turns a figure green. Options are listed by document, never ranked by likelihood.",
  },
  export: {
    id: "scene-export",
    chapter: "decide",
    vhFactor: 0.8,
    label: "Export",
    headline: "Export unlocks when every critical conflict has a decision.",
    marginNote:
      "The server verifies the HMAC signature and recomputes every rule before unlocking the fact sheet and fix list.",
  },
};

export const PROGRESS_CHAPTERS: Array<{
  id: ChapterId;
  label: string;
  targetId: string;
}> = [
  { id: "read", label: "Read", targetId: "scene-ai-reads" },
  { id: "check", label: "Check", targetId: "scene-code-checks" },
  { id: "decide", label: "Decide", targetId: "scene-you-decide" },
];

export interface DemoSheetCard {
  code: SourceCode;
  filename: string;
  kindLabel: string;
  period: string;
  excerpt: string[];
  handledBy: string;
}

export const DEMO_SHEETS: DemoSheetCard[] = [
  {
    code: "A",
    filename: "deck.md",
    kindLabel: "Seed pitch deck",
    period: "October 2026",
    excerpt: ["Slide 3: €42k MRR · €380k ARR", "Slide 6: Cash €653k · Runway 14 months"],
    handledBy: "Read by LLM, verified verbatim",
  },
  {
    code: "B",
    filename: "cap_table.csv",
    kindLabel: "Cap table",
    period: "November 2026",
    excerpt: ["Holder rows: 12,000,000 shares", "TOTAL row: 12,100,000 shares · Pool 10.0%"],
    handledBy: "Parsed by code only",
  },
  {
    code: "C",
    filename: "financial_model.csv",
    kindLabel: "Financial model",
    period: "Jan–Nov 2026",
    excerpt: ["2026-10 MRR: €42,000 (× 12 = €504,000)", "2026-10 Cash: €653,000 · Burn: €60,000"],
    handledBy: "Parsed by code only",
  },
  {
    code: "D",
    filename: "updates/2026-10.md",
    kindLabel: "Investor updates (Sep–Nov)",
    period: "October 2026",
    excerpt: ["MRR: 42 000 € · ARR run-rate €504k", "Cash €653k · Net burn €62k · Runway ~11 mo"],
    handledBy: "Read by LLM, verified verbatim",
  },
];

export const NINE_RULES = [
  { name: "SAME_FACT_DIFF", severity: "critical" as const },
  { name: "ARR_VS_MRR", severity: "critical" as const },
  { name: "RUNWAY", severity: "critical" as const },
  { name: "OWNERSHIP_SUM", severity: "critical" as const },
  { name: "OPTION_POOL", severity: "critical" as const },
  { name: "ROUND_TERMS", severity: "critical" as const },
  { name: "REVENUE_VS_CUSTOMERS", severity: "warning" as const },
  { name: "GROWTH_IMPLIED", severity: "warning" as const },
  { name: "STALE_FACT", severity: "warning" as const },
];

export const EXPORT_PREVIEW_ROWS = [
  {
    fact: "MRR",
    value: "€44,500",
    period: "Nov 2026",
    sourceCode: "C" as SourceCode,
    evidence: "Consistent across 2 documents",
    decided: false,
  },
  {
    fact: "ARR",
    value: "€504,000",
    period: "Oct 2026",
    sourceCode: "D" as SourceCode,
    evidence: "Stripe billing ledger, Oct 2026 (accounting)",
    decided: true,
  },
  {
    fact: "Runway",
    value: "10.9 months",
    period: "Oct 2026",
    sourceCode: "C" as SourceCode,
    evidence: "Qonto bank export, Oct 2026 (bank)",
    decided: true,
  },
  {
    fact: "Fully diluted shares",
    value: "12,000,000",
    period: "Nov 2026",
    sourceCode: "B" as SourceCode,
    evidence: "Signed register of shares, Nov 2026 (legal)",
    decided: true,
  },
  {
    fact: "Option pool (BSPCE)",
    value: "10.0%",
    period: "Current",
    sourceCode: "B" as SourceCode,
    evidence: "Board resolution BSPCE, 2026 (legal)",
    decided: true,
  },
];
