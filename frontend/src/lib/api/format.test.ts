import { describe, expect, it } from "vitest";
import { formatValue, runNotice, validateFounderValue } from "@/lib/api/format";
import type { Usage } from "@/lib/api/types";

const base: Usage = {
  mode: "llm",
  model: "openai/gpt-oss-20b",
  llm_calls: 2,
  tokens: 4000,
  quotes_checked: 43,
  quotes_rejected: 0,
  duration_ms: 18000,
  fallback_path: ["gpt-oss-20b:ok", "gpt-oss-20b:ok"],
};

describe("runNotice", () => {
  it("is silent when the model read everything, and for the recorded demo", () => {
    expect(runNotice(base)).toBeNull();
    expect(runNotice({ ...base, mode: "recorded" })).toBeNull();
  });

  it("warns that a regex-only run may miss figures", () => {
    expect(runNotice({ ...base, mode: "regex", model: null, fallback_path: ["regex"] })).toMatch(
      /Ran without AI.*may be missing/,
    );
  });

  it("names the backup model, the user's key, partial fallbacks and truncation", () => {
    const backup = { ...base, model: "qwen/qwen3.8-27b", fallback_path: ["gpt-oss-20b:429", "qwen3.8-27b:ok"] };
    expect(runNotice(backup)).toBe("Ran with qwen/qwen3.8-27b because the primary model is busy.");
    expect(runNotice({ ...base, fallback_path: ["byok/gpt-oss-20b:ok"] })).toBe("Using your Groq key.");
    // the primary answered the deck, then every model failed on the updates: the primary was not busy
    expect(runNotice({ ...base, fallback_path: ["gpt-oss-20b:ok", "gpt-oss-20b:429", "regex"] })).toBe(
      "Part of your documents ran without AI after the models failed, so some figures may be missing.",
    );
    expect(runNotice({ ...base, truncated: true })).toMatch(/did not fit the token budget/);
  });

  it("names the user's OpenRouter key, and both providers when no model ran", () => {
    expect(runNotice({ ...base, mode: "regex", model: null, fallback_path: ["regex"] })).toMatch(
      /Groq or OpenRouter key/,
    );
    const nemotron = "nvidia/nemotron-3.5-super-vl:free";
    expect(runNotice({ ...base, model: nemotron, fallback_path: ["byok-or/nemotron-3.5-super-vl:free:ok"] })).toBe(
      "Using your OpenRouter key.",
    );
    expect(
      runNotice({
        ...base,
        model: nemotron,
        fallback_path: ["byok-or/nemotron-3.5-super-vl:free:ok", "regex:backstop"],
      }),
    ).toMatch(/^Using your OpenRouter key\. Lines the model gave no verified figure for/);
  });

  it("says when the user's own key could not be used and which key ran instead", () => {
    const nemotron = "nvidia/nemotron-3.5-super-vl:free";
    const limited = ["byok-or/nemotron-3.5-super-vl:free:429", "byok-or/gemma-4-31b-it:free:429"];
    expect(runNotice({ ...base, model: nemotron, fallback_path: [...limited, "nemotron-3.5-super-vl:free:ok"] })).toBe(
      `Your OpenRouter key was at its limit, so ${nemotron} ran on Proofroom's key.`,
    );
    expect(runNotice({ ...base, fallback_path: ["byok/gpt-oss-20b:401", "gpt-oss-20b:ok"] })).toBe(
      "Your Groq key could not be used, so openai/gpt-oss-20b ran on Proofroom's key.",
    );
    expect(
      runNotice({ ...base, mode: "regex", model: null, fallback_path: ["byok/gpt-oss-20b:401", "regex"] }),
    ).toBe(
      "Ran without AI: your Groq key could not be used and no other model was available, so figures in your deck and updates may be missing. Cap table and financial model facts are complete.",
    );
  });

  it("names the real cause when lines were read without AI", () => {
    expect(runNotice({ ...base, mode: "regex", model: null, fallback_path: ["deadline", "regex"] })).toBe(
      "Ran without AI: the free models did not answer in time, so figures in your deck and updates may be missing. Cap table and financial model facts are complete. Try again in a minute.",
    );
    expect(runNotice({ ...base, fallback_path: ["gpt-oss-20b:ok", "deadline", "regex"] })).toBe(
      "Part of your documents was read without AI because the models did not answer in time, so some figures may be missing.",
    );
    expect(runNotice({ ...base, fallback_path: ["gpt-oss-20b:ok", "budget:regex"] })).toBe(
      "Part of your documents was read without AI because the run reached its token budget, so some figures may be missing.",
    );
    expect(runNotice({ ...base, fallback_path: ["gpt-oss-20b:ok", "budget", "regex"] })).toBe(
      "Part of your documents was read without AI because the run reached its token budget, so some figures may be missing.",
    );
  });
});

describe("formatValue", () => {
  it("keeps percentages distinguishable to two decimals", () => {
    expect(formatValue(66.666667, "%")).toBe("66.67%");
    expect(formatValue(66.7, "%")).toBe("66.7%");
    expect(formatValue(12, "%")).toBe("12.0%");
  });

  it("puts the minus sign before the euro sign", () => {
    expect(formatValue(-45600, "EUR/month")).toBe("−€45,600");
    expect(formatValue(45600, "EUR")).toBe("€45,600");
  });

  it("says when lines without a verified model figure went to the rule-based reader", () => {
    const notice = runNotice({ ...base, fallback_path: ["gpt-oss-20b:ok", "regex:backstop"] });
    expect(notice).toMatch(/read without AI/);
  });
});

describe("validateFounderValue", () => {
  it("rejects values no company can have, with the same messages as the server", () => {
    expect(validateFounderValue("founder_ownership", -5)).toBe("Percentage must be between 0 and 100");
    expect(validateFounderValue("option_pool", 105)).toBe("Percentage must be between 0 and 100");
    expect(validateFounderValue("fully_diluted_shares", 0)).toBe("Must be a whole number greater than 0");
    expect(validateFounderValue("fully_diluted_shares", 12000000.5)).toBe("Must be a whole number greater than 0");
    expect(validateFounderValue("headcount", 2.5)).toBe("Must be a whole number (0 or more)");
    expect(validateFounderValue("paying_customers", -1)).toBe("Must be a whole number (0 or more)");
    for (const fact of ["mrr", "arr", "revenue", "cash", "arpa", "round_size", "pre_money", "runway_months"]) {
      expect(validateFounderValue(fact, -45600)).toBe("Use 0 or more");
    }
    expect(validateFounderValue("growth_mom", -100.5)).toBe("Growth cannot be below -100%");
  });

  it("accepts a negative net burn, a falling or fast-growing month, and zero", () => {
    expect(validateFounderValue("net_burn", -10000)).toBeNull();
    expect(validateFounderValue("growth_mom", -12)).toBeNull();
    expect(validateFounderValue("growth_mom", 140)).toBeNull();
    expect(validateFounderValue("founder_ownership", 66.67)).toBeNull();
    const zeroAllowed = ["mrr", "arr", "revenue", "cash", "net_burn", "arpa", "paying_customers", "headcount",
      "option_pool", "growth_mom", "runway_months", "round_size", "pre_money"];
    for (const fact of zeroAllowed) expect(validateFounderValue(fact, 0)).toBeNull();
  });
});
