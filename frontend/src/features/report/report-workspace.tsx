"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ClipboardCopy, Download, Printer } from "lucide-react";
import { triggerDownload } from "@/lib/api/client";
import {
  formatFactName,
  formatPeriod,
  formatTimestamp,
  formatValue,
  sourceCodeForDoc,
} from "@/lib/api/format";
import type { ExportResult, FixItem } from "@/lib/api/types";
import { loadExportResult, loadRun, subscribeRunStore } from "@/lib/store/run-store";
import { SiteNavbar } from "@/components/site-navbar";
import {
  FounderTickMark,
  SourceBadge,
  TickmarkLegend,
} from "@/components/tickmarks";
import { StatusToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/** A code fence longer than any backtick run in content, so a ``` typed in a founder note cannot close the block. */
export function safeFence(content: string): string {
  const longest = (content.match(/`+/g) ?? []).reduce((max, run) => Math.max(max, run.length), 0);
  return "`".repeat(Math.max(3, longest + 1));
}

/** Everything the export holds in one Markdown file: no zip library needed. */
function fullPack(report: ExportResult, runId: string): string {
  const csv = report.fix_list_csv.trim();
  const json = JSON.stringify(report.decision_log, null, 2);
  const [csvFence, jsonFence] = [safeFence(csv), safeFence(json)];
  return [
    `# Proofroom data room pack (${runId})`,
    "",
    report.fact_sheet_md.trim(),
    "",
    report.readiness_report_md.trim(),
    "",
    "# Fix list (CSV)",
    "",
    `${csvFence}csv`,
    csv,
    csvFence,
    "",
    "# Decision log (JSON)",
    "",
    `${jsonFence}json`,
    json,
    jsonFence,
    "",
  ].join("\n");
}

export function ReportWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const run = useSyncExternalStore(subscribeRunStore, loadRun, () => null);
  const report = useSyncExternalStore(subscribeRunStore, loadExportResult, () => null);
  const [toastDismissed, setToastDismissed] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  // The toast belongs to this arrival from export only: the flag leaves the URL, so a reload does not repeat it.
  const [justExported] = useState(() => searchParams.get("exported") === "1");
  const toastVisible = Boolean(report) && justExported && !toastDismissed;
  useEffect(() => {
    if (searchParams.get("exported") === "1") router.replace("/report", { scroll: false });
  }, [router, searchParams]);

  const fixesByDoc = useMemo(() => {
    const map = new Map<string, FixItem[]>();
    if (!report) return map;
    for (const item of report.fix_list) {
      const group = map.get(item.doc) ?? [];
      group.push(item);
      map.set(item.doc, group);
    }
    return map;
  }, [report]);

  const evidenceChecklist = useMemo(() => {
    if (!report) return [];
    const set = new Set<string>();
    for (const entry of report.decision_log) {
      if (entry.evidence?.document) {
        set.add(`${entry.evidence.document} (${entry.evidence.kind})`);
      }
    }
    return Array.from(set).sort();
  }, [report]);

  // Counts only, straight from the export: no readiness score is invented.
  const summary = useMemo(() => {
    if (!report || !run) return null;
    const critical = run.conflicts.filter((c) => c.severity === "critical").length;
    const warnings = run.conflicts.length - critical;
    const log = report.decision_log;
    const deferred = log.filter((e) => e.type === "defer").length;
    const warningsDecided = log.filter((e) => e.severity === "warning" && e.type !== "defer").length;
    return {
      critical,
      criticalDone: log.filter((e) => e.severity === "critical" && e.evidence).length,
      warningsDecided,
      deferred,
      open: Math.max(0, warnings - warningsDecided - deferred),
      fixes: report.fix_list.length,
      evidence: evidenceChecklist.length,
      notChecked: run.not_checked.length,
    };
  }, [report, run, evidenceChecklist]);

  const copyFactSheet = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report.fact_sheet_md);
      setCopyState("copied");
    } catch {
      setCopyState("failed"); // no clipboard access (insecure origin or permission denied)
    }
  };

  // Every definition-difference decision, whatever its month (the fact sheet only shows the latest month).
  const glossaryItems = useMemo(() => {
    if (!report) return [];
    return report.decision_log.flatMap((entry) =>
      entry.type === "definition_difference" && entry.definitions
        ? Object.entries(entry.definitions).map(([key, definition]) => ({
            fact: entry.fact,
            month: entry.as_of,
            key,
            definition,
          }))
        : [],
    );
  }, [report]);

  return (
    <div className="flex flex-1 flex-col bg-sheet text-ink">
      <a href="#report-main" className="skip-link">
        Skip to report
      </a>

      <SiteNavbar
        context="report"
        runId={run?.run_id}
        usage={run?.usage}
        factCount={run?.facts.length}
      />

      <StatusToast
        visible={toastVisible}
        message="Exported"
        detail="Fact sheet, fix list, readiness report, and decision log are ready."
        onDismiss={() => setToastDismissed(true)}
      />

      <main id="report-main" className="flex-1 py-8 md:py-10">
        <div className="workpaper-container">
          {!report ? (
            <section className="workpaper-sheet max-w-xl p-6 sm:p-8 space-y-4">
              <h1 className="font-editorial text-[36px] text-ink">
                No exported report yet
              </h1>
              <p className="prose-measure text-[15.5px] text-graphite">
                Complete every critical conflict in Review to unlock the export gate and
                generate your fact sheet and fix list.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/review"
                  className="pr-pressable inline-flex min-h-[40px] items-center justify-center rounded-full border border-ink bg-ink px-5 py-2 text-[14px] font-medium text-sheet no-underline"
                >
                  Open review
                </Link>
                <Link
                  href="/workspace"
                  className="pr-pressable pr-hover-ink pr-hover-surface inline-flex min-h-[40px] items-center justify-center rounded-full border border-rule bg-paper px-5 py-2 text-[14px] font-medium text-ink no-underline"
                >
                  Open Workspace
                </Link>
              </div>
            </section>
          ) : (
            <div className="workpaper-grid items-start">
              {/* Columns 1–8: Executive Binder — Fact Sheet, Fixes per Document, Decision Log */}
              <div className="workpaper-main space-y-8">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <FounderTickMark size={20} />
                    <Badge tone="tick">Checkpoint passed</Badge>
                  </div>
                  <h1 className="font-editorial text-[38px] text-ink sm:text-[48px]">
                    Data room fact sheet &amp; readiness report
                  </h1>
                  <p className="font-mono text-[12.5px] text-muted tabular-nums">
                    {report.decision_log.length}{" "}
                    {report.decision_log.length === 1 ? "founder decision" : "founder decisions"}{" "}
                    recorded · {report.fix_list.length}{" "}
                    {report.fix_list.length === 1 ? "document update" : "document updates"} listed
                  </p>
                  <p className="text-[13px] text-graphite">Not a legal, tax or accounting audit.</p>
                </div>

                {summary ? (
                  <section
                    aria-labelledby="dd-summary-heading"
                    className="workpaper-sheet p-5 space-y-3"
                  >
                    <h2 id="dd-summary-heading" className="font-display text-[18px] text-ink">
                      Due diligence readiness
                    </h2>
                    <ul className="grid grid-cols-1 gap-3 text-[13px] text-graphite sm:grid-cols-2">
                      {[
                        [`${summary.criticalDone} of ${summary.critical}`, "critical conflicts decided with evidence"],
                        [`${summary.fixes}`, summary.fixes === 1 ? "document fix before sharing" : "document fixes before sharing"],
                        [`${summary.evidence}`, summary.evidence === 1 ? "evidence document to attach" : "evidence documents to attach"],
                        [`${summary.notChecked}`, summary.notChecked === 1 ? "area not checked" : "areas not checked"],
                      ].map(([value, label]) => (
                        <li key={label} className="rounded-[10px] border border-rule bg-sheet-raised/60 px-3.5 py-3">
                          <span className="block font-mono text-[22px] tabular-nums text-ink">{value}</span>{" "}
                          {label}
                        </li>
                      ))}
                    </ul>
                    <p className="text-[13px] tabular-nums text-graphite">
                      Warnings: {summary.warningsDecided} decided · {summary.deferred} deferred · {summary.open} open
                    </p>
                  </section>
                ) : null}

                {/* Download & Print Toolbar (FR-12) */}
                <div className="no-print flex flex-wrap items-center gap-2">
                  <Button
                    aria-label="Download full pack (.md)"
                    title={`proofroom-data-room-pack-${run?.run_id ?? "export"}.md`}
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      triggerDownload(
                        fullPack(report, run?.run_id ?? "export"),
                        `proofroom-data-room-pack-${run?.run_id ?? "export"}.md`,
                        "text/markdown;charset=utf-8",
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Full pack</span>
                  </Button>
                  <Button
                    aria-label="Copy fact sheet as Markdown"
                    variant="secondary"
                    size="sm"
                    onClick={copyFactSheet}
                  >
                    <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy fact sheet (MD)</span>
                  </Button>
                  <Button
                    title="proofroom-fact-sheet.md"
                    aria-label="Download fact sheet (.md)"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      triggerDownload(
                        report.fact_sheet_md,
                        "proofroom-fact-sheet.md",
                        "text/markdown;charset=utf-8",
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Fact sheet</span>
                  </Button>
                  <Button
                    title="proofroom-readiness-report.md"
                    aria-label="Download readiness report (.md)"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      triggerDownload(
                        report.readiness_report_md,
                        "proofroom-readiness-report.md",
                        "text/markdown;charset=utf-8",
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Readiness report</span>
                  </Button>
                  <Button
                    title="proofroom-fix-list.csv"
                    aria-label="Download fix list (.csv)"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      triggerDownload(
                        report.fix_list_csv,
                        "proofroom-fix-list.csv",
                        "text/csv;charset=utf-8",
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Fix list</span>
                  </Button>
                  <Button
                    title="proofroom-decision-log.json"
                    aria-label="Download decision log (.json)"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      triggerDownload(
                        JSON.stringify(report.decision_log, null, 2),
                        "proofroom-decision-log.json",
                        "application/json;charset=utf-8",
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Decision log</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => window.print()}
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Print / Save PDF</span>
                  </Button>
                  <span aria-live="polite" className="text-[12.5px] text-graphite">
                    {copyState === "copied"
                      ? "Copied"
                      : copyState === "failed"
                        ? "Copy failed: download the fact sheet instead."
                        : ""}
                  </span>
                </div>

                {/* Fact Sheet Table */}
                <section aria-labelledby="fact-sheet-heading" className="workpaper-sheet overflow-hidden">
                  <div className="border-b border-rule bg-sheet-raised/70 px-5 py-3.5">
                    <h2 id="fact-sheet-heading" className="font-display text-[18px] text-ink">
                      Verified fact sheet
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[13.5px]">
                      <thead>
                        <tr className="border-b border-rule font-mono text-[11.5px] text-muted">
                          <th className="px-4 py-2.5 font-normal">Fact</th>
                          <th className="px-4 py-2.5 text-right font-normal">Value</th>
                          <th className="px-4 py-2.5 font-normal">As of</th>
                          <th className="px-4 py-2.5 font-normal">Source</th>
                          <th className="px-4 py-2.5 font-normal">Evidence / status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {report.fact_sheet.map((row) => (
                          <tr key={row.fact} className="pr-hover-surface">
                            <td className="px-4 py-3 font-medium text-ink whitespace-nowrap">
                              {formatFactName(row.fact)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-ink whitespace-nowrap">
                              {formatValue(row.value, row.unit)}
                            </td>
                            <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-muted whitespace-nowrap">
                              {formatPeriod(row.as_of)}
                            </td>
                            <td className="px-4 py-3 font-mono text-[12px] text-graphite">
                              {row.source}
                            </td>
                            <td className="px-4 py-3 text-[12.5px]">
                              <span className="inline-flex items-start gap-1.5">
                                {row.decision ? (
                                  <FounderTickMark size={15} className="mt-0.5" />
                                ) : null}
                                <span
                                  className={row.decision ? "font-medium text-ink" : "text-graphite"}
                                >
                                  {row.evidence}
                                </span>
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {glossaryItems.length > 0 ? (
                    <div className="border-t border-rule bg-sheet-raised/70 px-5 py-4 space-y-2">
                      <h3 className="font-display text-[15px] text-ink">
                        Definition glossary
                      </h3>
                      <ul className="space-y-1 text-[13px] text-ink">
                        {glossaryItems.map((item, i) => (
                          <li key={`${item.fact}-${item.key}-${i}`}>
                            <strong>{formatFactName(item.fact)}</strong>
                            {item.month ? ` ${formatPeriod(item.month)}` : ""} ({item.key}):{" "}
                            <span className="text-graphite">{item.definition}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </section>

                {/* Document Fix List */}
                <section aria-labelledby="fix-list-heading" className="workpaper-sheet overflow-hidden">
                  <div className="border-b border-rule bg-sheet-raised/70 px-5 py-3.5">
                    <h2 id="fix-list-heading" className="font-display text-[18px] text-ink">
                      Documents to fix before sharing ({report.fix_list.length})
                    </h2>
                  </div>

                  <div className="divide-y divide-rule">
                    {fixesByDoc.size === 0 ? (
                      <p className="p-5 text-[14px] text-graphite">
                        No source document changes needed.
                      </p>
                    ) : (
                      Array.from(fixesByDoc.entries()).map(([doc, items]) => (
                        <div key={doc} className="p-5 space-y-3">
                          <div className="flex items-center gap-2">
                            <SourceBadge code={sourceCodeForDoc(doc)} />
                            <h3 className="font-mono text-[14px] font-medium text-ink">{doc}</h3>
                            <Badge tone="neutral">{items.length}</Badge>
                          </div>

                          <ul className="space-y-2 text-[13.5px]">
                            {items.map((item, idx) => (
                              <li
                                key={`${item.conflict_id}-${item.location}-${idx}`}
                                className="rounded-[10px] border border-rule bg-sheet-raised/60 px-3.5 py-2.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-medium text-ink">
                                    {item.location} · {formatFactName(item.fact)}
                                  </span>
                                  <span className="font-mono text-[11.5px] text-muted">
                                    {item.conflict_id}
                                  </span>
                                </div>
                                <p className="mt-1 text-[13px] tabular-nums text-graphite">
                                  {item.note}
                                </p>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                {/* Decision Log */}
                <section aria-labelledby="decision-log-heading" className="workpaper-sheet overflow-hidden">
                  <div className="border-b border-rule bg-sheet-raised/70 px-5 py-3.5">
                    <h2 id="decision-log-heading" className="font-display text-[18px] text-ink">
                      Founder decision log
                    </h2>
                  </div>

                  <div className="divide-y divide-rule">
                    {report.decision_log.length === 0 ? (
                      <p className="p-4 text-[13px] text-graphite sm:px-5">
                        No decisions recorded
                        {run && run.conflicts.length === 0 ? ": this run found no conflicts." : "."}
                      </p>
                    ) : null}
                    {report.decision_log.map((entry) => (
                      <div key={entry.conflict_id} className="p-4 sm:px-5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {entry.type !== "defer" ? (
                              <FounderTickMark size={16} />
                            ) : null}
                            <span className="font-mono text-[12px] text-muted">
                              {entry.conflict_id}
                            </span>
                            <span className="font-medium text-[14.5px] text-ink">
                              {formatFactName(entry.fact)}
                            </span>
                            <Badge tone={entry.type === "defer" ? "neutral" : "tick"}>
                              {entry.type}
                            </Badge>
                            {entry.value != null ? (
                              <span className="font-mono text-[13px] tabular-nums text-ink">
                                {formatValue(
                                  entry.value,
                                  run?.conflicts.find((c) => c.id === entry.conflict_id)?.unit ?? "",
                                )}
                              </span>
                            ) : null}
                          </div>
                          <time
                            dateTime={entry.decided_at}
                            className="font-mono text-[11.5px] tabular-nums text-muted"
                          >
                            {formatTimestamp(entry.decided_at)}
                          </time>
                        </div>

                        {entry.evidence ? (
                          <p className="text-[13px] text-graphite">
                            Evidence:{" "}
                            <strong className="font-medium text-ink">
                              {entry.evidence.document}
                            </strong>{" "}
                            ({entry.evidence.kind})
                          </p>
                        ) : null}
                        {entry.reason ? (
                          <p className="text-[13px] text-graphite">Note: {entry.reason}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Columns 9–12: Attach Evidence Checklist, Legend, Not Checked, Usage */}
              <div className="workpaper-margin space-y-5">
                <section className="workpaper-sheet border-tick/50 bg-tick-tint p-5 space-y-3">
                  <h2 className="font-display text-[17px] text-tick">
                    Attach to the data room
                  </h2>
                  {evidenceChecklist.length === 0 ? (
                    <p className="text-[13px] text-graphite">No evidence documents listed.</p>
                  ) : (
                    <ul className="space-y-2 text-[13px] text-ink">
                      {evidenceChecklist.map((ev) => (
                        <li key={ev} className="flex items-start gap-2">
                          <FounderTickMark size={15} className="mt-0.5" />
                          <span>{ev}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <TickmarkLegend compact />

                {run ? (
                  <>
                    <section className="workpaper-sheet p-5 space-y-2 text-[13px] text-graphite">
                      <h2 className="font-display text-[16px] text-ink">Not checked</h2>
                      <ul className="list-disc space-y-1 pl-4">
                        {run.not_checked.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </section>

                    <section className="workpaper-sheet p-5 space-y-1.5 text-[13px] tabular-nums text-graphite">
                      <h2 className="font-display text-[16px] text-ink">Run statistics</h2>
                      <p>
                        Extraction mode:{" "}
                        <strong className="font-mono text-ink">{run.usage.mode}</strong>
                        {run.usage.model ? ` (${run.usage.model})` : ""}
                      </p>
                      <p>
                        LLM calls:{" "}
                        <strong className="font-mono text-ink">{run.usage.llm_calls}</strong> ·
                        Tokens:{" "}
                        <strong className="font-mono text-ink">
                          {run.usage.tokens.toLocaleString("en-US")}
                        </strong>
                      </p>
                      <p>
                        Quotes checked:{" "}
                        <strong className="font-mono text-ink">
                          {run.usage.quotes_checked}
                        </strong>{" "}
                        · Rejected:{" "}
                        <strong className="font-mono text-ink">
                          {run.usage.quotes_rejected}
                        </strong>
                      </p>
                      {run.usage.input_tokens !== undefined ? (
                        <p>
                          Tokens in / out:{" "}
                          <strong className="font-mono text-ink">
                            {run.usage.input_tokens.toLocaleString("en-US")} /{" "}
                            {(run.usage.output_tokens ?? 0).toLocaleString("en-US")}
                          </strong>
                        </p>
                      ) : null}
                      {run.usage.fallback_path && run.usage.fallback_path.length > 0 ? (
                        <p className="break-words">
                          Fallback path:{" "}
                          <span className="font-mono text-ink">{run.usage.fallback_path.join(" > ")}</span>
                        </p>
                      ) : null}
                      {run.usage.recorded_at ? (
                        <p>Recorded run from {formatTimestamp(run.usage.recorded_at)}</p>
                      ) : null}
                      {run.usage.truncated ? (
                        <p>Some lines were over the per-call token budget; they are listed under Not checked.</p>
                      ) : null}
                    </section>
                  </>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
