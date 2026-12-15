"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ChangeEvent, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Download, KeyRound, Upload, X } from "lucide-react";
import {
  ApiProblemError,
  MAX_UPLOAD_BYTES,
  createRunFromFiles,
  getDemoDocuments,
  loadRecordedDemo,
  triggerDownload,
} from "@/lib/api/client";
import type { Problem, RunResult } from "@/lib/api/types";
import { confirmNewRun, loadRun, saveRun, subscribeRunStore } from "@/lib/store/run-store";
import { SiteNavbar } from "@/components/site-navbar";
import { SourceBadge, TickmarkLegend, type SourceCode } from "@/components/tickmarks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HonestWaitingPanel } from "@/features/workspace/waiting-panel";

const MAX_UPDATES = 12; // the backend accepts at most 12 investor updates

interface SlotSpec {
  id: "capTable" | "financialModel" | "deck" | "updates";
  code: SourceCode;
  title: string;
  accept: string;
  extensions: string[];
  required: boolean;
  multiple: boolean;
  hint: string;
  templateName: string;
}

// Headers and labels only: no number, so an unfilled blank never adds a fact or a contradiction.
const BLANK_TEMPLATES: Record<SlotSpec["id"], { name: string; content: string; mime: string }> = {
  capTable: {
    name: "cap_table.csv",
    content: "holder,holder_type,security,shares,invested_eur,as_of\n",
    mime: "text/csv;charset=utf-8",
  },
  financialModel: {
    name: "financial_model.csv",
    content: "month,mrr_eur,revenue_eur,cash_eur,net_burn_eur,headcount,paying_customers\n",
    mime: "text/csv;charset=utf-8",
  },
  deck: {
    name: "deck.md",
    content:
      "# Company — Deck\n\nFigures as of Month YYYY.\n\n## Slide 1 — Traction (Month YYYY)\n- MRR: €\n- ARR: €\n" +
      "- Paying customers:\n- MoM growth: %\n\n## Slide 2 — Cash and burn (Month YYYY)\n- Cash in the bank: €\n" +
      "- Net burn: €\n- Runway: months\n\n## Slide 3 — The round\n- Raising € at € pre-money\n" +
      "- Founders own % fully diluted\n- Option pool (BSPCE): %\n",
    mime: "text/markdown;charset=utf-8",
  },
  updates: {
    name: "YYYY-MM.md",
    content:
      "# Investor update, Month YYYY\n\n- MRR: €\n- Revenue: €\n- Paying customers:\n- Cash: €\n- Net burn: €\n" +
      "- Runway: months\n- Headcount:\n",
    mime: "text/markdown;charset=utf-8",
  },
};

const SLOTS: SlotSpec[] = [
  {
    id: "deck",
    code: "A",
    title: "Pitch deck",
    accept: ".md,.markdown,.txt,.pdf",
    extensions: [".md", ".markdown", ".txt", ".pdf"],
    required: true,
    multiple: false,
    hint: "Markdown with '## Slide N' headings, or a text PDF",
    templateName: "deck.md",
  },
  {
    id: "capTable",
    code: "B",
    title: "Cap table",
    accept: ".csv",
    extensions: [".csv"],
    required: true,
    multiple: false,
    hint: "CSV: holder, holder_type, security, shares, invested_eur, as_of. Include the round you are raising (pro-forma)",
    templateName: "cap_table.csv",
  },
  {
    id: "financialModel",
    code: "C",
    title: "Financial model",
    accept: ".csv",
    extensions: [".csv"],
    required: true,
    multiple: false,
    hint: "CSV: month, mrr_eur, revenue_eur, cash_eur, net_burn_eur, headcount, paying_customers",
    templateName: "financial_model.csv",
  },
  {
    id: "updates",
    code: "D",
    title: "Investor updates (optional)",
    accept: ".md,.markdown,.txt",
    extensions: [".md", ".markdown", ".txt"],
    required: false,
    multiple: true,
    hint: "Up to 12 monthly Markdown files named YYYY-MM.md; the three latest are read",
    templateName: "2026-10.md",
  },
];

function hasAllowedExtension(filename: string, extensions: string[]): boolean {
  const lower = filename.toLowerCase();
  return extensions.some((ext) => lower.endsWith(ext));
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadWorkbench({
  onRunComplete,
  onTryDemo,
  demoLoading,
}: {
  onRunComplete: (run: RunResult) => void;
  onTryDemo: () => void;
  demoLoading: boolean;
}) {
  const [capTable, setCapTable] = useState<File | null>(null);
  const [financialModel, setFinancialModel] = useState<File | null>(null);
  const [deck, setDeck] = useState<File | null>(null);
  const [updates, setUpdates] = useState<File[]>([]);
  const [slotErrors, setSlotErrors] = useState<Record<string, string>>({});
  const [dragSlot, setDragSlot] = useState<string | null>(null);
  const [byokProvider, setByokProvider] = useState<"groq" | "openrouter">("groq");
  const [byokKey, setByokKey] = useState("");
  const [keyError, setKeyError] = useState<string | null>(null);
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverProblem, setServerProblem] = useState<Problem | null>(null);
  const problemRef = useRef<HTMLDivElement>(null);
  // An error from the server (a 400 or 429) appears above the fold: bring it into view and to the keyboard.
  useEffect(() => {
    if (!serverProblem) return;
    problemRef.current?.focus({ preventScroll: true });
    problemRef.current?.scrollIntoView({ block: "center" });
  }, [serverProblem]);
  const [templateStatus, setTemplateStatus] = useState<string | null>(null);

  const existingRun = useSyncExternalStore(subscribeRunStore, loadRun, () => null);
  const groqInputId = useId();
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const allFiles: File[] = [
    ...(deck ? [deck] : []),
    ...(capTable ? [capTable] : []),
    ...(financialModel ? [financialModel] : []),
    ...updates,
  ];
  const totalBytes = allFiles.reduce((acc, f) => acc + f.size, 0);
  const usagePct = Math.min(100, Math.round((totalBytes / MAX_UPLOAD_BYTES) * 100));

  const validateAndApply = (slot: SlotSpec, incoming: FileList | File[]) => {
    const files = Array.from(incoming);
    if (files.length === 0) return;

    const nextErrors = { ...slotErrors };
    delete nextErrors[slot.id];

    const badExt = files.find((f) => !hasAllowedExtension(f.name, slot.extensions));
    if (badExt) {
      nextErrors[slot.id] = `${badExt.name} is not an accepted format (${slot.extensions.join(", ")}).`;
      setSlotErrors(nextErrors);
      return;
    }

    // Updates chosen one at a time add up; a file with the same name replaces the earlier one.
    const merged = [...updates.filter((p) => !files.some((f) => f.name === p.name)), ...files];
    if (slot.id === "updates" && merged.length > MAX_UPDATES) {
      nextErrors[slot.id] = `Upload at most ${MAX_UPDATES} investor updates.`;
      setSlotErrors(nextErrors);
      return;
    }

    const otherBytes = allFiles
      .filter((f) => {
        if (slot.id === "deck") return f !== deck;
        if (slot.id === "capTable") return f !== capTable;
        if (slot.id === "financialModel") return f !== financialModel;
        return !(updates.includes(f) && files.some((n) => n.name === f.name)); // a same-name update is replaced
      })
      .reduce((acc, f) => acc + f.size, 0);

    const addedBytes = slot.multiple
      ? files.reduce((acc, f) => acc + f.size, 0)
      : files[0].size;

    if (otherBytes + addedBytes > MAX_UPLOAD_BYTES) {
      nextErrors[slot.id] = `${files[0].name} pushes total upload above 4 MB (${formatBytes(otherBytes + addedBytes)}).`;
      setSlotErrors(nextErrors);
      return;
    }

    setSlotErrors(nextErrors);
    setServerProblem(null);

    if (slot.id === "deck") setDeck(files[0]);
    else if (slot.id === "capTable") setCapTable(files[0]);
    else if (slot.id === "financialModel") setFinancialModel(files[0]);
    else setUpdates(merged);
  };

  const handleDrop = (slot: SlotSpec, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragSlot(null);
    if (e.dataTransfer.files?.length) {
      validateAndApply(slot, e.dataTransfer.files);
    }
  };

  const handleFileInput = (slot: SlotSpec, e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) {
      validateAndApply(slot, e.target.files);
    }
    e.target.value = "";
  };

  const handleDownloadTemplate = async (slot: SlotSpec) => {
    const templateName = slot.templateName;
    try {
      setTemplateStatus(`Downloading ${slot.id === "updates" ? "sample updates" : templateName}…`);
      const docs = await getDemoDocuments();
      if (slot.id === "updates") {
        // all three months, so the full demo (22 conflicts) can be rebuilt from this page
        const names = Object.keys(docs.updates).sort();
        for (const name of names) triggerDownload(docs.updates[name], name, "text/markdown;charset=utf-8");
        // a browser may hold the 2nd and 3rd file behind a "multiple downloads" prompt: claim only what started
        setTemplateStatus(
          `Started ${names.length} sample downloads (${names.join(", ")}). If your browser asks, allow multiple downloads.`,
        );
        return;
      }
      if (templateName === "cap_table.csv") {
        triggerDownload(docs.cap_table, "cap_table.csv", "text/csv;charset=utf-8");
      } else if (templateName === "financial_model.csv") {
        triggerDownload(docs.financial_model, "financial_model.csv", "text/csv;charset=utf-8");
      } else {
        triggerDownload(docs.deck, "deck.md", "text/markdown;charset=utf-8");
      }
      setTemplateStatus(`Downloaded ${templateName}`);
    } catch {
      setTemplateStatus("Unable to reach the API for templates. Start the backend server and try again.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerProblem(null);

    const nextErrors: Record<string, string> = {};
    if (!deck) nextErrors.deck = "Add a pitch deck (.md or text .pdf) to run checks.";
    if (!capTable) nextErrors.capTable = "Add cap_table.csv to run checks.";
    if (!financialModel) nextErrors.financialModel = "Add financial_model.csv to run checks.";

    if (Object.keys(nextErrors).length > 0) {
      setSlotErrors(nextErrors);
      const firstKey = Object.keys(nextErrors)[0];
      inputRefs.current[firstKey]?.focus();
      return;
    }
    // A key pasted under the wrong provider would be sent to the other company: refuse it before any request.
    const key = byokKey.trim();
    if (byokProvider === "openrouter" && key.startsWith("gsk_")) {
      setShowKeyInput(true);
      setKeyError("This looks like a Groq key (gsk_…). Choose Groq, or paste an OpenRouter key.");
      return;
    }
    if (byokProvider === "groq" && key.startsWith("sk-or-")) {
      setShowKeyInput(true);
      setKeyError("This looks like an OpenRouter key (sk-or-…). Choose OpenRouter, or paste a Groq key.");
      return;
    }
    if (!confirmNewRun()) return;

    setSubmitting(true);
    try {
      const result = await createRunFromFiles({
        capTable: capTable!,
        financialModel: financialModel!,
        deck: deck!,
        updates,
        groqKey: byokProvider === "groq" ? byokKey.trim() || undefined : undefined,
        openRouterKey: byokProvider === "openrouter" ? byokKey.trim() || undefined : undefined,
      });
      setByokKey("");
      onRunComplete(result);
    } catch (err) {
      if (err instanceof ApiProblemError) {
        setServerProblem(err.problem);
      } else {
        setServerProblem({
          type: "about:blank",
          title: "Connection failed",
          status: 503,
          detail: "Could not reach the Proofroom backend. Ensure the API server is running and try again.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const activeNames = submitting
    ? allFiles.map((f) => f.name)
    : ["deck.md", "cap_table.csv", "financial_model.csv", "updates/2026-09..11.md"];

  const checklist = [
    { code: "A" as const, label: "Pitch deck", ready: Boolean(deck), required: true },
    { code: "B" as const, label: "Cap table", ready: Boolean(capTable), required: true },
    { code: "C" as const, label: "Financial model", ready: Boolean(financialModel), required: true },
    { code: "D" as const, label: "Investor updates", ready: updates.length > 0, required: false },
  ];

  return (
    <div className="workpaper-grid items-start">
      {/* Main 8 columns: Demo quick-launch + 2x2 Upload Workbench */}
      <div className="workpaper-main space-y-6">
        {submitting || demoLoading ? (
          <HonestWaitingPanel fileNames={activeNames} />
        ) : (
          <>
            {/* Quick-launch demo bar */}
            <div className="saas-card-interactive flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:px-6">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-[17px] text-ink">
                    Brindille SAS demo data room
                  </h2>
                  <Badge tone="neutral">Recorded run</Badge>
                </div>
                <p className="text-[14px] text-graphite">
                  Opens a recorded model run of a synthetic data room with 22 planted contradictions,
                  instantly and without using model quota. Run it live from the review screen.
                </p>
              </div>
              <Button
                variant="secondary"
                onClick={onTryDemo}
                data-testid="workspace-try-demo"
                className="shrink-0"
              >
                Try the demo
              </Button>
            </div>

            {/* 4-input Upload Workbench */}
            <form onSubmit={handleSubmit} noValidate className="workpaper-sheet p-5 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-rule pb-5">
                <div className="space-y-1">
                  <h2 className="font-display text-[20px] text-ink">
                    Upload your data room files
                  </h2>
                  <p className="text-[13.5px] text-graphite">
                    Drag and drop files into each slot below. Maximum combined size is 4 MB.
                  </p>
                  <p className="max-w-[60ch] text-[13px] text-graphite" data-testid="privacy-note">
                    Files are processed in memory and never stored. Your cap table and financial
                    model stay on the server; only deck and update lines that contain figures are
                    sent to the AI model provider, which may log them. For a confidential data
                    room, run Proofroom locally with Ollama.
                  </p>
                </div>

                <div className="w-full max-w-[180px] space-y-1.5 text-right">
                  <span className="font-mono text-[12px] tabular-nums text-muted">
                    {formatBytes(totalBytes)} / 4 MB
                  </span>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-sheet-raised">
                    <div
                      className="h-full rounded-full bg-ink transition-transform duration-200"
                      style={{
                        transform: `scaleX(${usagePct / 100})`,
                        transformOrigin: "left center",
                      }}
                    />
                  </div>
                </div>
              </div>

              {serverProblem ? (
                <div
                  ref={problemRef}
                  tabIndex={-1}
                  role="alert"
                  className="pr-reveal-up rounded-[8px] border border-redline/50 bg-redline-tint p-4 text-[14px] text-ink"
                >
                  <p className="font-semibold text-redline">{serverProblem.title}</p>
                  <p className="mt-1">{serverProblem.detail}</p>
                  {serverProblem.errors && serverProblem.errors.length > 0 ? (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-ink">
                      {serverProblem.errors.map((item, idx) => (
                        <li key={idx}>
                          {item.file ? <strong>{item.file}</strong> : null}
                          {item.row ? ` row ${item.row}` : null}
                          {item.column ? ` (${item.column})` : null}
                          {": "}
                          {item.problem}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {SLOTS.map((slot) => {
                  const filesForSlot =
                    slot.id === "deck"
                      ? deck
                        ? [deck]
                        : []
                      : slot.id === "capTable"
                        ? capTable
                          ? [capTable]
                          : []
                        : slot.id === "financialModel"
                          ? financialModel
                            ? [financialModel]
                            : []
                          : updates;
                  const err = slotErrors[slot.id];
                  const errorId = `slot-error-${slot.id}`;
                  const inputId = `slot-input-${slot.id}`;

                  return (
                    <div key={slot.id} className="flex flex-col gap-1.5">
                      <div
                        data-drag-over={dragSlot === slot.id ? "true" : "false"}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragSlot(slot.id);
                        }}
                        onDragLeave={() => setDragSlot(null)}
                        onDrop={(e) => handleDrop(slot, e)}
                        className="pr-dropzone flex flex-1 flex-col justify-between p-4"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <SourceBadge code={slot.code} />
                              <label
                                htmlFor={inputId}
                                className="text-[14px] font-semibold text-ink cursor-pointer"
                              >
                                {slot.title}
                                {slot.required ? (
                                  <span className="ml-1 text-redline" aria-hidden="true">
                                    *
                                  </span>
                                ) : null}
                              </label>
                            </div>

                            <div className="flex items-center">
                              <button
                                type="button"
                                onClick={() => handleDownloadTemplate(slot)}
                                className="pr-pressable inline-flex min-h-[30px] items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium text-muted hover:text-ink cursor-pointer"
                                aria-label={
                                  slot.id === "updates"
                                    ? "Download sample updates"
                                    : `Download sample ${slot.templateName}`
                                }
                                title={
                                  slot.id === "updates"
                                    ? "Download the three sample investor updates (demo files with planted contradictions)"
                                    : `Download sample ${slot.templateName} (demo file with planted contradictions)`
                                }
                              >
                                <Download className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                                <span>Sample</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const blank = BLANK_TEMPLATES[slot.id];
                                  triggerDownload(blank.content, blank.name, blank.mime);
                                  setTemplateStatus(`Downloaded blank ${blank.name}`);
                                }}
                                className="pr-pressable inline-flex min-h-[30px] items-center rounded-[6px] px-2 text-[12px] font-medium text-muted hover:text-ink cursor-pointer"
                                aria-label={`Download blank ${BLANK_TEMPLATES[slot.id].name}`}
                                title={`Download blank ${BLANK_TEMPLATES[slot.id].name} (headers and labels only)`}
                              >
                                Blank
                              </button>
                            </div>
                          </div>

                          <p className="mt-2 text-[12px] leading-[1.5] text-graphite">
                            {dragSlot === slot.id ? (
                              <span className="font-medium text-tick">
                                Drop file to attach to {slot.title.toLowerCase()}
                              </span>
                            ) : (
                              slot.hint
                            )}
                          </p>
                        </div>

                        <input
                          ref={(el) => {
                            inputRefs.current[slot.id] = el;
                          }}
                          id={inputId}
                          name={slot.id}
                          type="file"
                          accept={slot.accept}
                          multiple={slot.multiple}
                          aria-invalid={err ? "true" : undefined}
                          aria-describedby={err ? errorId : undefined}
                          onChange={(e) => handleFileInput(slot, e)}
                          className="sr-only"
                        />

                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => inputRefs.current[slot.id]?.click()}
                          >
                            <Upload className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                            <span>
                              {filesForSlot.length > 0 ? "Replace" : "Choose file"}
                            </span>
                          </Button>

                          {filesForSlot.map((file) => (
                            <span
                              key={file.name}
                              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-rule bg-paper px-2.5 py-1 text-[12px] text-ink"
                            >
                              <span className="truncate max-w-[140px] font-mono">{file.name}</span>
                              <span className="font-mono tabular-nums text-[11px] text-muted">
                                {formatBytes(file.size)}
                              </span>
                              <button
                                type="button"
                                aria-label={`Remove ${file.name}`}
                                onClick={() => {
                                  if (slot.id === "deck") setDeck(null);
                                  else if (slot.id === "capTable") setCapTable(null);
                                  else if (slot.id === "financialModel") setFinancialModel(null);
                                  else setUpdates((prev) => prev.filter((u) => u !== file));
                                }}
                                className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted hover:text-ink cursor-pointer"
                              >
                                <X className="h-3 w-3" strokeWidth={1.7} aria-hidden="true" />
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>

                      {err ? (
                        <p
                          id={errorId}
                          role="alert"
                          className="pr-reveal-up text-[13px] font-medium text-redline"
                        >
                          {err}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {/* Optional bring-your-own key: Groq or OpenRouter (free models only) */}
              <div className="border-t border-rule pt-4">
                <button
                  type="button"
                  onClick={() => setShowKeyInput((v) => !v)}
                  aria-expanded={showKeyInput}
                  className="pr-pressable inline-flex min-h-[38px] items-center gap-2 text-[13px] font-medium text-graphite hover:text-ink cursor-pointer"
                >
                  <KeyRound className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                  <span>
                    {showKeyInput
                      ? "Hide optional API key"
                      : "Optional: use your own Groq or OpenRouter API key for this run"}
                  </span>
                </button>

                {showKeyInput ? (
                  <div className="pr-reveal-up mt-2.5 max-w-md space-y-2">
                    <fieldset className="flex flex-wrap items-center gap-4 text-[13px] text-ink">
                      <legend className="sr-only">Key provider</legend>
                      {(["groq", "openrouter"] as const).map((provider) => (
                        <label key={provider} className="inline-flex min-h-[30px] cursor-pointer items-center gap-2">
                          <input
                            type="radio"
                            name="byok_provider"
                            value={provider}
                            checked={byokProvider === provider}
                            onChange={() => {
                              setByokProvider(provider);
                              setByokKey(""); // a key never follows the radio to the other provider
                              setKeyError(null);
                            }}
                            className="h-4 w-4 accent-ink"
                          />
                          {provider === "groq" ? "Groq" : "OpenRouter"}
                        </label>
                      ))}
                    </fieldset>
                    <label
                      htmlFor={groqInputId}
                      className="block text-[13px] font-medium text-ink"
                    >
                      {byokProvider === "groq"
                        ? "Groq API key (sent once in X-Groq-Key header, never stored)"
                        : "OpenRouter API key (sent once in X-OpenRouter-Key header, never stored; free models only)"}
                    </label>
                    <input
                      id={groqInputId}
                      name="byok_key"
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      value={byokKey}
                      onChange={(e) => {
                        setByokKey(e.target.value);
                        setKeyError(null);
                      }}
                      aria-invalid={keyError ? "true" : undefined}
                      aria-describedby={keyError ? `${groqInputId}-error` : undefined}
                      placeholder={byokProvider === "groq" ? "gsk_…" : "sk-or-…"}
                      className="w-full min-h-[42px] rounded-[10px] border border-rule-strong bg-sheet px-3.5 py-2 text-[16px] text-ink placeholder:text-muted sm:text-[14.5px]"
                    />
                    {keyError ? (
                      <p id={`${groqInputId}-error`} role="alert" className="text-[13px] font-medium text-redline">
                        {keyError}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4">
                <p className="text-[13px] text-muted">
                  {templateStatus ??
                    "Sample files are the Brindille SAS demo, with planted contradictions. Blank files have headers and labels only."}
                </p>
                <Button type="submit" variant="primary" size="lg" disabled={submitting} aria-busy={submitting}>
                  Run tie-out check
                </Button>
              </div>
            </form>
          </>
        )}
      </div>

      {/* Right 4 columns: Readiness Checklist + Active Session + Tie-Out Legend */}
      <div className="workpaper-margin space-y-5">
        <aside className="workpaper-sheet p-5 space-y-3">
          <p className="font-display text-[16px] text-ink">Upload checklist</p>
          <ul className="space-y-2 text-[13px]">
            {checklist.map((item) => (
              <li
                key={item.code}
                className="flex items-center justify-between gap-2 rounded-[10px] border border-rule bg-sheet-raised px-3 py-2"
              >
                <span className="inline-flex items-center gap-2 text-ink">
                  <SourceBadge code={item.code} />
                  <span>{item.label}</span>
                </span>
                {item.ready ? (
                  <span className="inline-flex items-center gap-1 font-medium text-tick">
                    <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    Added
                  </span>
                ) : (
                  <span className="font-mono text-[11.5px] text-muted">
                    {item.required ? "Required" : "Optional"}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </aside>

        {existingRun ? (
          <aside className="workpaper-sheet p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-[16px] text-ink">Active session</p>
              <Badge tone="neutral">{existingRun.run_id}</Badge>
            </div>
            <p className="text-[13px] tabular-nums text-graphite">
              {existingRun.facts.length} facts · {existingRun.conflicts.length} conflicts
              loaded in this browser tab.
            </p>
            <Link
              href="/review"
              className="pr-pressable pr-hover-ink pr-hover-surface inline-flex min-h-[38px] w-full items-center justify-center rounded-full border border-rule bg-sheet-raised px-4 text-[13px] font-medium text-ink no-underline"
            >
              Resume review
            </Link>
          </aside>
        ) : null}

        <TickmarkLegend compact />
      </div>
    </div>
  );
}

export function WorkspacePageView() {
  const router = useRouter();
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  const handleRunComplete = useCallback(
    (run: RunResult) => {
      saveRun(run);
      router.push("/review");
    },
    [router],
  );

  const handleTryDemo = useCallback(async () => {
    if (!confirmNewRun()) return;
    setDemoError(null);
    setDemoLoading(true);
    try {
      const run = await loadRecordedDemo();
      saveRun(run);
      router.push("/review");
    } catch (err) {
      const msg =
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Could not reach the Proofroom API. Try again in a moment.";
      setDemoError(msg);
    } finally {
      setDemoLoading(false);
    }
  }, [router]);

  return (
    <div className="flex flex-1 flex-col bg-sheet text-ink">
      <a href="#workspace-main" className="skip-link">
        Skip to upload workspace
      </a>

      <SiteNavbar context="workspace" />

      <main id="workspace-main" className="flex-1 py-8 md:py-10">
        <div className="workpaper-container space-y-6">
          <div className="space-y-2">
            <h1 className="font-editorial text-[40px] text-ink sm:text-[50px]">
              Data room workspace
            </h1>
            <p className="prose-measure text-[15.5px] text-graphite">
              Upload your four files to run deterministic tie-out checks, or start from the
              Brindille SAS sample data room.
            </p>
          </div>

          {demoError ? (
            <div
              role="alert"
              className="pr-reveal-up rounded-[8px] border border-redline/50 bg-redline-tint p-4 text-[14px] text-ink"
            >
              <strong className="text-redline">Demo unavailable:</strong> {demoError}
            </div>
          ) : null}

          <UploadWorkbench
            onRunComplete={handleRunComplete}
            onTryDemo={handleTryDemo}
            demoLoading={demoLoading}
          />
        </div>
      </main>
    </div>
  );
}
