import type { SourceCode } from "@/components/tickmarks";
import type { Usage } from "@/lib/api/types";

const FACT_LABELS: Record<string, string> = {
  mrr: "MRR",
  arr: "ARR",
  revenue: "Revenue",
  cash: "Cash in bank",
  net_burn: "Net burn",
  runway_months: "Runway",
  headcount: "Headcount",
  paying_customers: "Paying customers",
  growth_mom: "MoM growth",
  round_size: "Round size",
  pre_money: "Pre-money valuation",
  founder_ownership: "Founder ownership",
  option_pool: "Option pool",
  fully_diluted_shares: "Fully diluted shares",
  arpa: "ARPA",
  declared_total_shares: "Declared total shares",
};

const RULE_LABELS: Record<string, string> = {
  SAME_FACT_DIFF: "Same fact disagrees across documents",
  ARR_VS_MRR: "ARR differs from 12 × MRR by more than 5%",
  RUNWAY: "Runway differs from cash ÷ net burn by more than 1 month",
  OWNERSHIP_SUM: "Cap table rows do not match declared total",
  OPTION_POOL: "Option pool differs from cap table by more than 0.5 pts",
  ROUND_TERMS: "Round terms differ from cap table by more than 1%",
  REVENUE_VS_CUSTOMERS: "ARPA differs from MRR ÷ paying customers by more than 10%",
  GROWTH_IMPLIED: "Claimed MoM growth differs from model MRR by more than 3 pts",
  STALE_FACT: "Deck figure is older than the latest investor update",
};

let numberFormats: Record<"eur" | "int" | "dec" | "pct", Intl.NumberFormat> | null = null;

// Built on first use, not at import: creating Intl formatters is slow, and the upload screen loads this module.
function fmt() {
  numberFormats ??= {
    eur: new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }),
    int: new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 0,
    }),
    dec: new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }),
    // Two decimals for percentages, so 66.67% (cap table) and 66.7% (deck) stay distinguishable.
    pct: new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    }),
  };
  return numberFormats;
}

export function formatFactName(key: string): string {
  return FACT_LABELS[key] ?? key.replaceAll("_", " ");
}

export function formatRuleDescription(rule: string): string {
  return RULE_LABELS[rule] ?? rule;
}

export function formatValue(value: number | null | undefined, unit: string): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  if (unit.startsWith("EUR")) {
    return fmt().eur.format(value);
  }
  if (unit === "%") {
    return `${fmt().pct.format(value)}%`;
  }
  if (unit === "months") {
    return `${fmt().dec.format(value)} months`;
  }
  if (unit === "shares") {
    return `${fmt().int.format(value)} shares`;
  }
  return fmt().int.format(value);
}

export function formatDelta(from: number, to: number, unit: string): string {
  const diff = to - from;
  const sign = diff > 0 ? "+" : diff < 0 ? "−" : "";
  const abs = Math.abs(diff);
  if (unit.startsWith("EUR")) {
    return `${sign}${fmt().eur.format(abs)}`;
  }
  if (unit === "%") {
    return `${sign}${fmt().pct.format(abs)} pts`;
  }
  if (unit === "months") {
    return `${sign}${fmt().dec.format(abs)} mo`;
  }
  return `${sign}${fmt().int.format(abs)}`;
}

export function formatPeriod(asOf: string | null | undefined): string {
  if (!asOf) return "Current";
  const match = /^(\d{4})-(\d{2})$/.exec(asOf);
  if (!match) return asOf;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const date = new Date(Date.UTC(year, month, 1));
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function sourceCodeForDoc(doc: string): SourceCode {
  if (doc === "cap_table.csv") return "B";
  if (doc === "financial_model.csv") return "C";
  if (doc.startsWith("updates/") || /^\d{4}-\d{2}\.md$/i.test(doc)) return "D";
  return "A";
}

export function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

/**
 * Plain-language note on how a run read the deck and updates, from usage.mode and usage.fallback_path.
 * Null when the configured model read everything (or the run is the recorded demo).
 */
export function runNotice(usage: Usage): string | null {
  const path = usage.fallback_path ?? [];
  if (usage.mode === "regex") {
    return "Ran without AI: no model was available (free limit reached or none configured), so figures in your deck and updates may be missing. Cap table and financial model facts are complete. Add your own Groq key on the upload screen to run with a model.";
  }
  if (usage.mode !== "llm" && usage.mode !== "ollama") return null;
  const notes: string[] = [];
  if (path.some((p) => p.startsWith("byok/") && p.endsWith(":ok"))) {
    notes.push("Using your Groq key.");
  } else if (usage.model && path.some((p) => /:(429|limited)$/.test(p))) {
    notes.push(`Ran with ${usage.model} because the primary model is busy.`);
  }
  if (path.includes("regex") || path.includes("budget:regex")) {
    notes.push("Part of your documents ran without AI after the models failed, so some figures may be missing.");
  } else if (path.includes("regex:unread-lines")) {
    notes.push("The model reached its output limit, so the remaining lines were read without AI; those figures were checked against their quotes too.");
  }
  if (usage.truncated) {
    notes.push("Some lines did not fit the token budget and were not read; they are listed under Not checked.");
  }
  return notes.length > 0 ? notes.join(" ") : null;
}
