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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-sheet-raised px-5 py-3.5">
        <div>
          <h2
            id="facts-ledger-heading"
            className="font-display text-[20px] font-bold text-ink"
          >
            Extracted facts ledger
          </h2>
          <p className="text-[13px] text-graphite tabular-nums">
            {visibleFacts.length} of {facts.length} verified facts across {docs.length} documents
          </p>
        </div>

        <label className="flex items-center gap-2 text-[13px] font-medium text-graphite">
          <span>Document</span>
          <select
            value={docFilter}
            onChange={(e) => setDocFilter(e.target.value)}
            className="min-h-[38px] rounded-[5px] border border-field bg-paper px-2.5 text-[14px] text-ink"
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
        <table className="w-full border-collapse text-left text-[14px]">
          <thead>
            <tr className="border-b border-rule bg-paper text-[13px] font-medium text-graphite">
              <th className="px-4 py-2.5">Fact</th>
              <th className="px-4 py-2.5">Period</th>
              <th className="px-4 py-2.5 text-right">Value</th>
              <th className="px-4 py-2.5">Source</th>
              <th className="px-4 py-2.5">Verbatim quote</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule bg-paper">
            {visibleFacts.map((f) => (
              <tr key={f.id}>
                <td className="px-4 py-2.5 font-medium text-ink whitespace-nowrap">
                  {formatFactName(f.fact)}
                </td>
                <td className="px-4 py-2.5 tabular-nums text-graphite whitespace-nowrap">
                  {formatPeriod(f.as_of)}
                </td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-ink whitespace-nowrap">
                  {formatValue(f.value, f.unit)}
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap">
                  <span className="inline-flex items-center gap-2 text-[13px] text-ink">
                    <SourceBadge code={sourceCodeForDoc(f.source.doc)} />
                    <span>
                      {f.source.doc} · {f.source.location}
                    </span>
                  </span>
                </td>
                <td className="px-4 py-2.5 text-[13px] text-graphite">
                  <span className="inline-flex items-start gap-1.5">
                    <QuoteVerifiedMark className="mt-0.5 h-3.5 w-3.5" />
                    <span>“{f.source.quote}”</span>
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
