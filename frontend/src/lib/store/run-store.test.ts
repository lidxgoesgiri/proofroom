import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Decision, ExportResult } from "@/lib/api/types";
import {
  confirmNewRun,
  hasUnexportedDecisions,
  loadExportResult,
  saveDecisions,
  saveExportResult,
} from "@/lib/store/run-store";

const decided = { "C-01": { conflict_id: "C-01" } as Decision, "C-02": { conflict_id: "C-02" } as Decision };

describe("run store", () => {
  beforeEach(() => window.sessionStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("drops a stored export once a decision changes, so the report never shows a stale checkpoint", () => {
    saveExportResult({ fact_sheet: [], decision_log: [] } as unknown as ExportResult);
    expect(loadExportResult()).not.toBeNull();
    saveDecisions({});
    expect(loadExportResult()).toBeNull();
  });

  it("starts a new run without asking when no decision would be lost", () => {
    const confirm = vi.spyOn(window, "confirm");
    expect(confirmNewRun()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("asks before a new run discards decisions, and respects the answer", () => {
    saveDecisions(decided);
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    expect(confirmNewRun()).toBe(false);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("2 decisions"));
    expect(confirmNewRun()).toBe(true);
  });

  it("flags decisions as unsaved until they are exported", () => {
    expect(hasUnexportedDecisions()).toBe(false);
    saveDecisions(decided);
    expect(hasUnexportedDecisions()).toBe(true);
    saveExportResult({ fact_sheet: [], decision_log: [] } as unknown as ExportResult);
    expect(hasUnexportedDecisions()).toBe(false);
  });
});
