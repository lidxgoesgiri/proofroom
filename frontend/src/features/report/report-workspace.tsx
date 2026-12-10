"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Download, Printer } from "lucide-react";
import { triggerDownload } from "@/lib/api/client";
import {
  formatFactName,
  formatPeriod,
  formatTimestamp,
  formatValue,
  sourceCodeForDoc,
} from "@/lib/api/format";
import type { FixItem } from "@/lib/api/types";
import { loadExportResult, loadRun, subscribeRunStore } from "@/lib/store/run-store";
import { AppHeader } from "@/components/app-header";
import {
  FounderTickMark,
  SourceBadge,
  TickmarkLegend,
} from "@/components/tickmarks";
import { StatusToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function ReportWorkspace() {
  const searchParams = useSearchParams();
  const run = useSyncExternalStore(subscribeRunStore, loadRun, () => null);
  const report = useSyncExternalStore(subscribeRunStore, loadExportResult, () => null);
  const [toastDismissed, setToastDismissed] = useState(false);
  const toastVisible =
    Boolean(report) && searchParams.get("exported") === "1" && !toastDismissed;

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

  const glossaryItems = useMemo(() => {
    if (!report) return [];
    const items: Array<{ fact: string; key: string; definition: string }> = [];
    for (const row of report.fact_sheet) {
      if (!row.definitions) continue;
      for (const [k, def] of Object.entries(row.definitions)) {
        items.push({ fact: row.fact, key: k, definition: def });
      }
    }
    return items;
  }, [report]);

  return (
    <div className="flex flex-1 flex-col bg-sheet text-ink">
      <a href="#report-main" className="skip-link">
        Skip to report
      </a>

      <AppHeader
        activeStep="decide"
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
              <h1 className="font-display text-[31px] font-bold text-ink">
                No exported report yet
              </h1>
              <p className="prose-measure text-[16px] text-graphite">
                Complete every critical conflict in Review to unlock the export gate and
                generate your fact sheet and fix list.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/review"
                  className="pr-pressable inline-flex min-h-[44px] items-center justify-center rounded-[5px] border border-ink bg-ink px-5 py-2.5 text-[16px] font-medium text-paper no-underline"
                >
                  Open review
                </Link>
                <Link
                  href="/#start"
                  className="pr-pressable pr-hover-ink inline-flex min-h-[44px] items-center justify-center rounded-[5px] border border-field bg-paper px-5 py-2.5 text-[16px] font-medium text-ink no-underline"
                >
                  Start a new run
                </Link>
              </div>
            </section>
          ) : (
            <div className="workpaper-grid items-start">
              {/* Columns 1–8: Fact Sheet, Fixes per Document, Decision Log, Not Checked */}
              <div className="workpaper-main space-y-8">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <FounderTickMark size={24} />
                      <Badge tone="tick">Checkpoint passed</Badge>
                    </div>
                    <h1 className="font-display text-[31px] font-bold text-ink sm:text-[39px]">
                      Data room fact sheet &amp; readiness report
                    </h1>
                    <p className="text-[14px] text-graphite tabular-nums">
                      {report.decision_log.length} founder decisions recorded ·{" "}
                      {report.fix_list.length} document updates listed
                    </p>
                  </div>

                  <Link
                    href="/review"
                    className="no-print pr-pressable pr-hover-ink inline-flex min-h-[44px] items-center rounded-[5px] border border-field bg-paper px-4 text-[14px] font-medium text-ink no-underline"
                  >
                    Back to review
                  </Link>
                </div>

                {/* Download & Print Toolbar (FR-12) */}
                <div className="no-print flex flex-wrap gap-2.5">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      triggerDownload(
                        report.fact_sheet_md,
                        "proofroom-fact-sheet.md",
                        "text/markdown;charset=utf-8",
                      )
                    }
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Fact sheet (.md)</span>
                  </Button>
                  <Button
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
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Readiness report (.md)</span>
                  </Button>
                  <Button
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
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Fix list (.csv)</span>
                  </Button>
                  <Button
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
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Decision log (.json)</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => window.print()}
                  >
                    <Printer className="h-4 w-4" aria-hidden="true" />
                    <span>Print / Save PDF</span>
                  </Button>
                </div>

                {/* Fact Sheet Table */}
                <section aria-labelledby="fact-sheet-heading" className="workpaper-sheet overflow-hidden">
                  <div className="border-b border-rule bg-sheet-raised px-5 py-3">
                    <h2
                      id="fact-sheet-heading"
                      className="font-display text-[20px] font-bold text-ink"
                    >
                      Verified fact sheet
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[14px]">
                      <thead>
                        <tr className="border-b border-rule text-[13px] font-medium text-graphite">
                          <th className="px-4 py-2.5">Fact</th>
                          <th className="px-4 py-2.5 text-right">Value</th>
                          <th className="px-4 py-2.5">As of</th>
                          <th className="px-4 py-2.5">Source</th>
                          <th className="px-4 py-2.5">Evidence / status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {report.fact_sheet.map((row) => (
                          <tr key={row.fact}>
                            <td className="px-4 py-3 font-medium text-ink whitespace-nowrap">
                              {formatFactName(row.fact)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink whitespace-nowrap">
                              {formatValue(row.value, row.unit)}
                            </td>
                            <td className="px-4 py-3 tabular-nums text-graphite whitespace-nowrap">
                              {formatPeriod(row.as_of)}
                            </td>
                            <td className="px-4 py-3 text-[13px] text-graphite">
                              {row.source}
                            </td>
                            <td className="px-4 py-3 text-[13px]">
                              <span className="inline-flex items-start gap-1.5">
                                {row.decision ? (
                                  <FounderTickMark size={16} className="mt-0.5" />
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
                    <div className="border-t border-rule bg-sheet-raised px-5 py-4 space-y-2">
                      <h3 className="font-display text-[16px] font-semibold text-ink">
                        Definition glossary
                      </h3>
                      <ul className="space-y-1 text-[13px] text-ink">
                        {glossaryItems.map((item, i) => (
                          <li key={`${item.fact}-${item.key}-${i}`}>
                            <strong>{formatFactName(item.fact)}</strong> ({item.key}):{" "}
                            {item.definition}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </section>

                {/* Document Fix List */}
                <section aria-labelledby="fix-list-heading" className="workpaper-sheet overflow-hidden">
                  <div className="border-b border-rule bg-sheet-raised px-5 py-3">
                    <h2
                      id="fix-list-heading"
                      className="font-display text-[20px] font-bold text-ink"
                    >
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
                            <h3 className="font-semibold text-[16px] text-ink">{doc}</h3>
                            <Badge tone="neutral">{items.length}</Badge>
                          </div>

                          <ul className="space-y-2 text-[14px]">
                            {items.map((item, idx) => (
                              <li
                                key={`${item.conflict_id}-${item.location}-${idx}`}
                                className="rounded-[5px] border border-rule bg-sheet-raised px-3.5 py-2.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-medium text-ink">
                                    {item.location} · {formatFactName(item.fact)}
                                  </span>
                                  <span className="font-mono text-[12px] text-graphite">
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
                  <div className="border-b border-rule bg-sheet-raised px-5 py-3">
                    <h2
                      id="decision-log-heading"
                      className="font-display text-[20px] font-bold text-ink"
                    >
                      Founder decision log
                    </h2>
                  </div>

                  <div className="divide-y divide-rule">
                    {report.decision_log.map((entry) => (
                      <div key={entry.conflict_id} className="p-4 sm:px-5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {entry.type !== "defer" ? (
                              <FounderTickMark size={18} />
                            ) : null}
                            <span className="font-mono text-[13px] font-semibold text-graphite">
                              {entry.conflict_id}
                            </span>
                            <span className="font-semibold text-[15px] text-ink">
                              {formatFactName(entry.fact)}
                            </span>
                            <Badge tone={entry.type === "defer" ? "neutral" : "tick"}>
                              {entry.type}
                            </Badge>
                          </div>
                          <time
                            dateTime={entry.decided_at}
                            className="text-[12px] tabular-nums text-graphite"
                          >
                            {formatTimestamp(entry.decided_at)}
                          </time>
                        </div>

                        {entry.evidence ? (
                          <p className="text-[13px] text-ink">
                            Evidence:{" "}
                            <strong>{entry.evidence.document}</strong> ({entry.evidence.kind})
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
                <section className="rounded-md border border-tick bg-tick-tint p-4 space-y-2.5">
                  <h2 className="font-display text-[18px] font-bold text-tick">
                    Attach to the data room
                  </h2>
                  {evidenceChecklist.length === 0 ? (
                    <p className="text-[13px] text-graphite">No evidence documents listed.</p>
                  ) : (
                    <ul className="space-y-1.5 text-[13px] text-ink">
                      {evidenceChecklist.map((ev) => (
                        <li key={ev} className="flex items-start gap-2">
                          <FounderTickMark size={16} className="mt-0.5" />
                          <span>{ev}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <TickmarkLegend compact />

                {run ? (
                  <>
                    <section className="rounded-md border border-rule bg-paper p-4 space-y-2 text-[13px] text-graphite">
                      <h2 className="font-display text-[16px] font-semibold text-ink">
                        Not checked
                      </h2>
                      <ul className="list-disc space-y-1 pl-4">
                        {run.not_checked.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </section>

                    <section className="rounded-md border border-rule bg-paper p-4 space-y-1.5 text-[13px] tabular-nums text-graphite">
                      <h2 className="font-display text-[16px] font-semibold text-ink">
                        Run statistics
                      </h2>
                      <p>
                        Extraction mode: <strong className="text-ink">{run.usage.mode}</strong>
                        {run.usage.model ? ` (${run.usage.model})` : ""}
                      </p>
                      <p>
                        LLM calls: <strong className="text-ink">{run.usage.llm_calls}</strong> ·
                        Tokens:{" "}
                        <strong className="text-ink">
                          {run.usage.tokens.toLocaleString("en-US")}
                        </strong>
                      </p>
                      <p>
                        Quotes checked:{" "}
                        <strong className="text-ink">{run.usage.quotes_checked}</strong> ·
                        Rejected:{" "}
                        <strong className="text-ink">{run.usage.quotes_rejected}</strong>
                      </p>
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
