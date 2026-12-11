import { beforeEach, describe, expect, it } from "vitest";
import type { ExportResult } from "@/lib/api/types";
import { loadExportResult, saveDecisions, saveExportResult } from "@/lib/store/run-store";

describe("run store", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("drops a stored export once a decision changes, so the report never shows a stale checkpoint", () => {
    saveExportResult({ fact_sheet: [], decision_log: [] } as unknown as ExportResult);
    expect(loadExportResult()).not.toBeNull();
    saveDecisions({});
    expect(loadExportResult()).toBeNull();
  });
});
