"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Download, FileText, KeyRound, Upload, X } from "lucide-react";
import {
  ApiProblemError,
  MAX_UPLOAD_BYTES,
  createRunFromFiles,
  getDemoDocuments,
  triggerDownload,
} from "@/lib/api/client";
import { formatElapsed } from "@/lib/api/format";
import type { Problem, RunResult } from "@/lib/api/types";
import { SourceBadge, TickmarkLegend, type SourceCode } from "@/components/tickmarks";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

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
    hint: "CSV: holder, holder_type, security, shares, invested_eur, as_of",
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
    hint: "Up to 6 monthly Markdown files named YYYY-MM.md",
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

/**
 * Honest waiting panel (UI-08): replaces the form while backend processes the upload.
 * No fake stages or simulated percentages — only real elapsed time and active file cards.
 */
function HonestWaitingPanel({ fileNames }: { fileNames: string[] }) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const isLong = elapsedSec >= 60;
  const count = Math.max(fileNames.length, 4);

  return (
    <section
      aria-live="polite"
      aria-busy="true"
      className="workpaper-sheet p-6 sm:p-8"
    >
      <div className="space-y-2">
        <p className="text-[13px] font-medium text-graphite">Processing data room</p>
        <h3 className="font-display text-[31px] font-bold text-ink tabular-nums">
          {isLong
            ? "Still reading. Large files can take longer."
            : `Reading ${count} ${count === 1 ? "file" : "files"}, ${formatElapsed(elapsedSec)}`}
        </h3>
        <p className="prose-measure text-[15px] text-graphite">
          Waiting for a single response from the server. Deck and update quotes are checked
          verbatim; CSVs are parsed directly by code.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {fileNames.map((name, idx) => (
          <div
            key={`${name}-${idx}`}
            className="relative overflow-hidden rounded-[5px] border border-rule bg-sheet-raised p-4"
          >
            <div
              aria-hidden="true"
              className="pr-scan-bar pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-ink/35"
            />
            <div className="flex items-center gap-2.5">
              <FileText className="h-4 w-4 shrink-0 text-graphite" aria-hidden="true" />
              <span className="truncate text-[14px] font-medium text-ink">{name}</span>
            </div>
            <p className="mt-1.5 text-[12px] text-graphite">In progress…</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function StartPanel({
  onRunComplete,
  onTryDemo,
  demoLoading,
  headingRef,
}: {
  onRunComplete: (run: RunResult) => void;
  onTryDemo: () => void;
  demoLoading: boolean;
  headingRef?: React.Ref<HTMLHeadingElement>;
}) {
  const [capTable, setCapTable] = useState<File | null>(null);
  const [financialModel, setFinancialModel] = useState<File | null>(null);
  const [deck, setDeck] = useState<File | null>(null);
  const [updates, setUpdates] = useState<File[]>([]);
  const [slotErrors, setSlotErrors] = useState<Record<string, string>>({});
  const [dragSlot, setDragSlot] = useState<string | null>(null);
  const [groqKey, setGroqKey] = useState("");
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverProblem, setServerProblem] = useState<Problem | null>(null);
  const [templateStatus, setTemplateStatus] = useState<string | null>(null);

  const groqInputId = useId();
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const allFiles: File[] = [
    ...(deck ? [deck] : []),
    ...(capTable ? [capTable] : []),
    ...(financialModel ? [financialModel] : []),
    ...updates,
  ];
  const totalBytes = allFiles.reduce((acc, f) => acc + f.size, 0);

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

    if (slot.id === "updates" && files.length > 6) {
      nextErrors[slot.id] = "Upload at most 6 investor update files.";
      setSlotErrors(nextErrors);
      return;
    }

    const otherBytes = allFiles
      .filter((f) => {
        if (slot.id === "deck") return f !== deck;
        if (slot.id === "capTable") return f !== capTable;
        if (slot.id === "financialModel") return f !== financialModel;
        return !updates.includes(f);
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
    else setUpdates(files);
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

  const handleDownloadTemplate = async (templateName: string) => {
    try {
      setTemplateStatus(`Downloading ${templateName}…`);
      const docs = await getDemoDocuments();
      if (templateName === "cap_table.csv") {
        triggerDownload(docs.cap_table, "cap_table.csv", "text/csv;charset=utf-8");
      } else if (templateName === "financial_model.csv") {
        triggerDownload(docs.financial_model, "financial_model.csv", "text/csv;charset=utf-8");
      } else if (templateName === "deck.md") {
        triggerDownload(docs.deck, "deck.md", "text/markdown;charset=utf-8");
      } else {
        const oct = docs.updates["2026-10.md"] ?? Object.values(docs.updates)[0] ?? "";
        triggerDownload(oct, "2026-10.md", "text/markdown;charset=utf-8");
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

    setSubmitting(true);
    try {
      const result = await createRunFromFiles({
        capTable: capTable!,
        financialModel: financialModel!,
        deck: deck!,
        updates,
        groqKey: groqKey.trim() || undefined,
      });
      setGroqKey("");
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

  return (
    <section
      id="start"
      aria-labelledby="start-heading"
      className="scroll-mt-20 bg-sheet py-14 md:py-20"
    >
      <div className="workpaper-container">
        <div className="workpaper-grid items-start">
          <div className="workpaper-main space-y-6">
            <div className="space-y-2">
              <p className="text-[13px] font-medium text-graphite">Start a tie-out check</p>
              <h2
                id="start-heading"
                ref={headingRef}
                tabIndex={-1}
                className="font-display text-[31px] font-bold text-ink sm:text-[39px] focus:outline-none"
              >
                Try the demo or upload your data room
              </h2>
              <p className="prose-measure text-[16px] text-graphite">
                Test Proofroom immediately with the fictional Brindille SAS seed data room
                (22 planted contradictions across all 9 rules), or drop your own files below.
              </p>
            </div>

            {submitting || demoLoading ? (
              <HonestWaitingPanel fileNames={activeNames} />
            ) : (
              <>
                {/* Instant Demo Card */}
                <div className="workpaper-sheet flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-[20px] font-bold text-ink">
                        Brindille SAS demo data room
                      </h3>
                      <Badge tone="neutral">6 files · Cached extraction</Badge>
                    </div>
                    <p className="text-[14px] text-graphite">
                      Deck, cap table, 11-month model, and three investor updates — ready to
                      review in under a second.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={onTryDemo}
                    className="shrink-0"
                  >
                    Try the demo
                  </Button>
                </div>

                {/* Upload Form */}
                <form onSubmit={handleSubmit} noValidate className="workpaper-sheet p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-3">
                    <div>
                      <h3 className="font-display text-[20px] font-bold text-ink">
                        Upload your files
                      </h3>
                      <p className="text-[13px] text-graphite">
                        Proofroom doesn&apos;t store your files. Total upload limit: 4 MB.
                      </p>
                    </div>
                    <span className="text-[13px] tabular-nums text-graphite">
                      Selected: {formatBytes(totalBytes)} / 4 MB
                    </span>
                  </div>

                  {serverProblem ? (
                    <div
                      role="alert"
                      className="pr-reveal-up rounded-[5px] border border-redline bg-redline-tint p-4 text-[14px] text-ink"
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
                              {item.message}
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
                        <div key={slot.id} className="space-y-1.5">
                          <div
                            data-drag-over={dragSlot === slot.id ? "true" : "false"}
                            onDragOver={(e) => {
                              e.preventDefault();
                              setDragSlot(slot.id);
                            }}
                            onDragLeave={() => setDragSlot(null)}
                            onDrop={(e) => handleDrop(slot, e)}
                            className="pr-dropzone rounded-[6px] p-4"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <SourceBadge code={slot.code} />
                                <label
                                  htmlFor={inputId}
                                  className="text-[15px] font-semibold text-ink cursor-pointer"
                                >
                                  {slot.title}
                                  {slot.required ? (
                                    <span className="ml-1 text-redline" aria-hidden="true">
                                      *
                                    </span>
                                  ) : null}
                                </label>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleDownloadTemplate(slot.templateName)}
                                className="pr-pressable inline-flex min-h-[32px] items-center gap-1 rounded px-2 text-[12px] font-medium text-graphite hover:text-ink cursor-pointer"
                                title={`Download sample ${slot.templateName}`}
                              >
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Template</span>
                              </button>
                            </div>

                            <p className="mt-1.5 text-[12px] leading-[1.4] text-graphite">
                              {slot.hint}
                            </p>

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

                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => inputRefs.current[slot.id]?.click()}
                              >
                                <Upload className="h-4 w-4" aria-hidden="true" />
                                <span>
                                  {filesForSlot.length > 0 ? "Replace file" : "Choose file"}
                                </span>
                              </Button>

                              {filesForSlot.map((file) => (
                                <span
                                  key={file.name}
                                  className="inline-flex max-w-full items-center gap-1.5 rounded border border-rule bg-paper px-2 py-1 text-[13px] text-ink"
                                >
                                  <span className="truncate max-w-[160px]">{file.name}</span>
                                  <span className="tabular-nums text-[11px] text-graphite">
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
                                    className="inline-flex h-5 w-5 items-center justify-center rounded text-graphite hover:text-ink cursor-pointer"
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>

                          {/* Calm inline rejection — 200ms --ease-out, zero shake */}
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

                  {/* Optional Bring-Your-Own Groq key (FR-15) */}
                  <div className="border-t border-rule pt-4">
                    <button
                      type="button"
                      onClick={() => setShowKeyInput((v) => !v)}
                      aria-expanded={showKeyInput}
                      className="pr-pressable inline-flex min-h-[40px] items-center gap-2 text-[14px] font-medium text-graphite hover:text-ink cursor-pointer"
                    >
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {showKeyInput
                          ? "Hide optional Groq API key"
                          : "Optional: use your own Groq API key for this run"}
                      </span>
                    </button>

                    {showKeyInput ? (
                      <div className="pr-reveal-up mt-2.5 max-w-md space-y-1.5">
                        <label
                          htmlFor={groqInputId}
                          className="block text-[13px] font-medium text-ink"
                        >
                          Groq API key (sent in X-Groq-Key header, never stored or logged)
                        </label>
                        <input
                          id={groqInputId}
                          name="groq_key"
                          type="password"
                          autoComplete="off"
                          spellCheck={false}
                          value={groqKey}
                          onChange={(e) => setGroqKey(e.target.value)}
                          placeholder="gsk_…"
                          className="w-full min-h-[44px] rounded-[5px] border border-field bg-paper px-3 py-2 text-[16px] text-ink"
                        />
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <p className="text-[13px] text-graphite">
                      {templateStatus ?? "Templates match the Brindille SAS format."}
                    </p>
                    <Button type="submit" variant="primary" size="lg">
                      Run tie-out check
                    </Button>
                  </div>
                </form>
              </>
            )}
          </div>

          <div className="workpaper-margin space-y-5 md:pt-10">
            <TickmarkLegend />
            <div className="rounded-md border border-rule bg-paper p-4 text-[13px] text-graphite space-y-2">
              <p className="font-semibold text-ink">Stateless by design</p>
              <p>
                No database, no accounts, and no uploaded file storage. Results are
                HMAC-signed by the server and held only in your browser tab until you
                close it.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
