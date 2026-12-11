import type { Decision, ExportResult, RunResult } from "@/lib/api/types";

const RUN_KEY = "proofroom:active-run";
const DECISIONS_KEY = "proofroom:active-decisions";
const EXPORT_KEY = "proofroom:active-export";

const listeners = new Set<() => void>();
let cachedRunRaw: string | null = null;
let cachedRunParsed: RunResult | null = null;
let cachedDecisionsRaw: string | null = null;
let cachedDecisionsParsed: Record<string, Decision> = {};
let cachedExportRaw: string | null = null;
let cachedExportParsed: ExportResult | null = null;

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribeRunStore(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function readRaw(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWrite(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

function safeRemove(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore.
  }
}

export function saveRun(run: RunResult): void {
  safeWrite(RUN_KEY, run);
  safeWrite(DECISIONS_KEY, {});
  safeRemove(EXPORT_KEY);
  notify();
}

export function loadRun(): RunResult | null {
  const raw = readRaw(RUN_KEY);
  if (raw === cachedRunRaw) return cachedRunParsed;
  cachedRunRaw = raw;
  if (!raw) {
    cachedRunParsed = null;
    return null;
  }
  try {
    cachedRunParsed = JSON.parse(raw) as RunResult;
  } catch {
    cachedRunParsed = null;
  }
  return cachedRunParsed;
}

export function saveDecisions(decisions: Record<string, Decision>): void {
  safeWrite(DECISIONS_KEY, decisions);
  safeRemove(EXPORT_KEY); // an export made before this decision no longer matches it
  notify();
}

const EMPTY_DECISIONS: Record<string, Decision> = {};

export function loadDecisions(): Record<string, Decision> {
  const raw = readRaw(DECISIONS_KEY);
  if (raw === cachedDecisionsRaw) return cachedDecisionsParsed;
  cachedDecisionsRaw = raw;
  if (!raw) {
    cachedDecisionsParsed = EMPTY_DECISIONS;
    return EMPTY_DECISIONS;
  }
  try {
    cachedDecisionsParsed = JSON.parse(raw) as Record<string, Decision>;
  } catch {
    cachedDecisionsParsed = EMPTY_DECISIONS;
  }
  return cachedDecisionsParsed;
}

export function getEmptyDecisionsSnapshot(): Record<string, Decision> {
  return EMPTY_DECISIONS;
}

/** Decisions no export has captured yet: they live only in this tab. */
export function hasUnexportedDecisions(): boolean {
  return Object.keys(loadDecisions()).length > 0 && !readRaw(EXPORT_KEY);
}

/** A new run replaces the active run and its decisions, so ask first when that would lose work. */
export function confirmNewRun(): boolean {
  const count = Object.keys(loadDecisions()).length;
  if (count === 0) return true;
  return window.confirm(
    `Start a new run? The ${count} ${count === 1 ? "decision" : "decisions"} on the current run will be discarded.`,
  );
}

export function saveExportResult(result: ExportResult): void {
  safeWrite(EXPORT_KEY, result);
  notify();
}

export function loadExportResult(): ExportResult | null {
  const raw = readRaw(EXPORT_KEY);
  if (raw === cachedExportRaw) return cachedExportParsed;
  cachedExportRaw = raw;
  if (!raw) {
    cachedExportParsed = null;
    return null;
  }
  try {
    cachedExportParsed = JSON.parse(raw) as ExportResult;
  } catch {
    cachedExportParsed = null;
  }
  return cachedExportParsed;
}
