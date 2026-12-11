"use client";

import { useMemo, useState } from "react";
import type { Fact } from "@/lib/api/types";
import {
  formatFactName,
  formatPeriod,
  formatValue,
  sourceCodeForDoc,
} from "@/lib/api/format";
import { QuoteVerifiedMark, SourceBadge } from "@/components/tickmarks";

export function FactsLedger({ facts }: { facts: Fact[] }) {
  const [docFilter, setDocFilter] = useState<string>("all");

  const docs = useMemo(
    () => Array.from(new Set(facts.map((f) => f.source.doc))).sort(),
    [facts],
  );

  const visibleFacts = useMemo(
    () =>
      docFilter === "all"
        ? facts
        : facts.filter((f) => f.source.doc === docFilter),
    [facts, docFilter],
  );

  return (
    <section aria-labelledby="facts-ledger-heading" className="workpaper-sheet overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-sheet-raised/70 px-5 py-4">
        <div>
          <h2 id="facts-ledger-heading" className="font-display text-[19px] text-ink">
            Extracted facts ledger
          </h2>
          <p className="font-mono text-[12px] text-muted tabular-nums">
            {visibleFacts.length} of {facts.length} verified facts across {docs.length} documents
          </p>
        </div>

        <label className="flex items-center gap-2 text-[13px] font-medium text-graphite">
          <span>Document</span>
          <select
            value={docFilter}
            onChange={(e) => setDocFilter(e.target.value)}
            className="min-h-[36px] rounded-full border border-rule-strong bg-sheet px-3 text-[13px] text-ink"
          >
            <option value="all">All documents</option>
            {docs.map((doc) => (
              <option key={doc} value={doc}>
                {doc}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13.5px]">
          <thead>
            <tr className="border-b border-rule bg-paper font-mono text-[11.5px] text-muted">
              <th className="px-4 py-2.5 font-normal">Fact</th>
              <th className="px-4 py-2.5 font-normal">Period</th>
              <th className="px-4 py-2.5 text-right font-normal">Value</th>
              <th className="px-4 py-2.5 font-normal">Source</th>
              <th className="px-4 py-2.5 font-normal">Verbatim quote</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule bg-paper">
            {visibleFacts.map((f) => (
              <tr key={f.id} className="pr-hover-surface">
                <td className="px-4 py-2.5 font-medium text-ink whitespace-nowrap">
                  {formatFactName(f.fact)}
                </td>
                <td className="px-4 py-2.5 font-mono text-[12.5px] tabular-nums text-muted whitespace-nowrap">
                  {formatPeriod(f.as_of)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums text-ink whitespace-nowrap">
                  {formatValue(f.value, f.unit)}
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap">
                  <span className="inline-flex items-center gap-2 font-mono text-[12px] text-ink">
                    <SourceBadge code={sourceCodeForDoc(f.source.doc)} />
                    <span>
                      {f.source.doc} · {f.source.location}
                    </span>
                  </span>
                </td>
                <td className="px-4 py-2.5 text-[12.5px] text-graphite">
                  <span className="inline-flex items-start gap-1.5">
                    <QuoteVerifiedMark className="mt-0.5 h-3.5 w-3.5" />
                    <mark className="rounded-[2px] bg-highlight px-1 text-ink">
                      “{f.source.quote}”
                    </mark>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
