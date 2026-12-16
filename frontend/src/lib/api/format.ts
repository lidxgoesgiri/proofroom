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
    return value < 0 ? `−${fmt().eur.format(-value)}` : fmt().eur.format(value); // −€45,600, like the server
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

const PERCENT_FACTS = new Set(["founder_ownership", "option_pool"]);
const SHARE_FACTS = new Set(["fully_diluted_shares", "declared_total_shares"]);
const WHOLE_FACTS = new Set(["headcount", "paying_customers"]);
const NON_NEGATIVE_FACTS = new Set(["mrr", "arr", "revenue", "cash", "arpa", "round_size", "pre_money", "runway_months"]);

/**
 * Why a value the founder typed cannot be true for this fact, or null. Same rules and messages as the server's
 * validate_value: net burn may be negative (cash-flow positive) and growth may fall or pass 100%.
 */
export function validateFounderValue(fact: string, value: number): string | null {
  const whole = Number.isInteger(value);
  if (PERCENT_FACTS.has(fact) && (value < 0 || value > 100)) return "Percentage must be between 0 and 100";
  if (SHARE_FACTS.has(fact) && (!whole || value <= 0)) return "Must be a whole number greater than 0";
  if (WHOLE_FACTS.has(fact) && (!whole || value < 0)) return "Must be a whole number (0 or more)";
  if (NON_NEGATIVE_FACTS.has(fact) && value < 0) return "Use 0 or more";
  if (fact === "growth_mom" && value < -100) return "Growth cannot be below -100%";
  return null;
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
  // the user's own key is tried first: "byok/..." for Groq, "byok-or/..." for OpenRouter
  const keySteps = path.filter((p) => p.startsWith("byok"));
  const keyUsed = keySteps.find((p) => p.endsWith(":ok"));
  const keyFailed = keySteps.length > 0 && !keyUsed;
  const keyName = (step: string) => (step.startsWith("byok-or/") ? "OpenRouter" : "Groq");
  const timedOut = path.includes("deadline");
  if (usage.mode === "regex") {
    const lost = "so figures in your deck and updates may be missing. Cap table and financial model facts are complete.";
    if (timedOut) return `Ran without AI: the free models did not answer in time, ${lost} Try again in a minute.`;
    if (keyFailed) {
      return `Ran without AI: your ${keyName(keySteps[0])} key could not be used and no other model was available, ${lost}`;
    }
    return `Ran without AI: no model was available (free limit reached or none configured), ${lost} Add your own Groq or OpenRouter key on the upload screen to run with a model.`;
  }
  if (usage.mode !== "llm" && usage.mode !== "ollama") return null;
  const notes: string[] = [];
  const firstServerStep = path.find((p) => !p.startsWith("byok"));
  if (keyUsed) {
    notes.push(`Using your ${keyName(keyUsed)} key.`);
  } else if (keyFailed && usage.model) {
    const limited = keySteps.some((p) => /:(429|limited)$/.test(p));
    notes.push(
      `Your ${keyName(keySteps[0])} key ${limited ? "was at its limit" : "could not be used"}, so ${usage.model} ran on Proofroom's key.`,
    );
  } else if (usage.model && firstServerStep && /:(429|limited)$/.test(firstServerStep)) {
    notes.push(`Ran with ${usage.model} because the primary model is busy.`);
  }
  if (timedOut) {
    notes.push("Part of your documents was read without AI because the models did not answer in time, so some figures may be missing.");
  } else if (path.includes("budget") || path.includes("budget:regex")) {
    notes.push("Part of your documents was read without AI because the run reached its token budget, so some figures may be missing.");
  } else if (path.includes("regex")) {
    notes.push("Part of your documents ran without AI after the models failed, so some figures may be missing.");
  } else if (path.includes("regex:backstop")) {
    notes.push("Lines the model gave no verified figure for were also read without AI; those figures were checked against their quotes too.");
  }
  if (usage.truncated) {
    notes.push("Some lines did not fit the token budget and were not read; they are listed under Not checked.");
  }
  return notes.length > 0 ? notes.join(" ") : null;
}
