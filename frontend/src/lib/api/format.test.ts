import { describe, expect, it } from "vitest";
import { formatValue, runNotice } from "@/lib/api/format";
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
    expect(runNotice({ ...base, fallback_path: ["gpt-oss-20b:ok", "gpt-oss-20b:429", "regex"] })).toMatch(
      /Part of your documents ran without AI/,
    );
    expect(runNotice({ ...base, truncated: true })).toMatch(/did not fit the token budget/);
  });
});

describe("formatValue", () => {
  it("keeps percentages distinguishable to two decimals", () => {
    expect(formatValue(66.666667, "%")).toBe("66.67%");
    expect(formatValue(66.7, "%")).toBe("66.7%");
    expect(formatValue(12, "%")).toBe("12.0%");
  });

  it("says when lines without a verified model figure went to the rule-based reader", () => {
    const notice = runNotice({ ...base, fallback_path: ["gpt-oss-20b:ok", "regex:backstop"] });
    expect(notice).toMatch(/read without AI/);
  });
});
