import type {
  CheckpointProblem,
  Decision,
  DemoResponse,
  Documents,
  ExportResult,
  Health,
  PreviewResult,
  Problem,
  RunResult,
} from "@/lib/api/types";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB

export class ApiProblemError extends Error {
  problem: Problem | CheckpointProblem;

  constructor(problem: Problem | CheckpointProblem) {
    super(problem.detail || problem.title);
    this.name = "ApiProblemError";
    this.problem = problem;
  }
}

export function isCheckpointProblem(
  problem: Problem | CheckpointProblem,
): problem is CheckpointProblem {
  return problem.status === 422 && "undecided_critical" in problem;
}

async function parseError(res: Response): Promise<ApiProblemError> {
  try {
    const body = (await res.json()) as Problem | CheckpointProblem;
    if (body && typeof body.detail === "string") {
      return new ApiProblemError(body);
    }
  } catch {
    // Fall through to generic problem.
  }

  return new ApiProblemError({
    type: "about:blank",
    title: res.statusText || "Request failed",
    status: res.status,
    detail: `The server returned HTTP ${res.status}. Check your files and try again.`,
  });
}

export async function getHealth(): Promise<Health> {
  const res = await fetch("/api/v1/health", { cache: "no-store" });
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as Health;
}

async function getDemo(): Promise<DemoResponse> {
  const res = await fetch("/api/v1/demo", { cache: "no-store" });
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as DemoResponse;
}

export async function getDemoDocuments(): Promise<Documents> {
  return (await getDemo()).files;
}

/** The recorded demo run: instant, no model call, no quota, not rate limited. */
export async function loadRecordedDemo(): Promise<RunResult> {
  return (await getDemo()).recorded_run;
}

export async function createRunFromFiles(params: {
  capTable: File;
  financialModel: File;
  deck: File;
  updates: File[];
  groqKey?: string;
  openRouterKey?: string;
}): Promise<RunResult> {
  const form = new FormData();
  form.append("cap_table", params.capTable, params.capTable.name);
  form.append("financial_model", params.financialModel, params.financialModel.name);
  form.append("deck", params.deck, params.deck.name);
  for (const upd of params.updates) {
    form.append("updates", upd, upd.name);
  }

  const headers: Record<string, string> = {};
  if (params.groqKey && params.groqKey.trim()) {
    headers["X-Groq-Key"] = params.groqKey.trim();
  }
  if (params.openRouterKey && params.openRouterKey.trim()) {
    headers["X-OpenRouter-Key"] = params.openRouterKey.trim();
  }

  const res = await fetch("/api/v1/runs", {
    method: "POST",
    body: form,
    headers,
  });

  if (!res.ok) throw await parseError(res);
  return (await res.json()) as RunResult;
}

/** "Run live": sends the demo files to POST /runs, so the configured model reads them now (uses free quota). */
export async function runDemoDataRoom(): Promise<RunResult> {
  const docs = await getDemoDocuments();
  const form = new FormData();
  form.append(
    "cap_table",
    new Blob([docs.cap_table], { type: "text/csv" }),
    "cap_table.csv",
  );
  form.append(
    "financial_model",
    new Blob([docs.financial_model], { type: "text/csv" }),
    "financial_model.csv",
  );
  form.append(
    "deck",
    new Blob([docs.deck], { type: "text/markdown" }),
    docs.deck_name || "deck.md",
  );
  for (const [name, content] of Object.entries(docs.updates || {})) {
    form.append("updates", new Blob([content], { type: "text/markdown" }), name);
  }

  const res = await fetch("/api/v1/runs", {
    method: "POST",
    body: form,
  });

  if (!res.ok) throw await parseError(res);
  return (await res.json()) as RunResult;
}

/**
 * Impact of one decision, recomputed with the founder's other decisions so far (the same inputs export uses).
 * An aborted signal rejects with an AbortError, which callers ignore: a newer choice replaced this preview.
 */
export async function previewDecision(
  run: RunResult,
  decision: Decision,
  decisions: Decision[] = [],
  signal?: AbortSignal,
): Promise<PreviewResult> {
  const res = await fetch("/api/v1/runs/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ run, decision, decisions }),
    signal,
  });

  if (!res.ok) throw await parseError(res);
  return (await res.json()) as PreviewResult;
}

export async function createExport(
  run: RunResult,
  decisions: Decision[],
): Promise<ExportResult> {
  const res = await fetch("/api/v1/exports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ run, decisions }),
  });

  if (!res.ok) throw await parseError(res);
  return (await res.json()) as ExportResult;
}

export function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
