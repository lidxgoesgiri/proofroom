import type { SourceCode } from "@/components/tickmarks";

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

const eurFmt = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const intFmt = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const decFmt = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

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
    return eurFmt.format(value);
  }
  if (unit === "%") {
    return `${decFmt.format(value)}%`;
  }
  if (unit === "months") {
    return `${decFmt.format(value)} months`;
  }
  if (unit === "shares") {
    return `${intFmt.format(value)} shares`;
  }
  return intFmt.format(value);
}

export function formatDelta(from: number, to: number, unit: string): string {
  const diff = to - from;
  const sign = diff > 0 ? "+" : diff < 0 ? "−" : "";
  const abs = Math.abs(diff);
  if (unit.startsWith("EUR")) {
    return `${sign}${eurFmt.format(abs)}`;
  }
  if (unit === "%") {
    return `${sign}${decFmt.format(abs)} pts`;
  }
  if (unit === "months") {
    return `${sign}${decFmt.format(abs)} mo`;
  }
  return `${sign}${intFmt.format(abs)}`;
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
