"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { formatElapsed } from "@/lib/api/format";

/**
 * Honest waiting panel: replaces upload workbench while backend processes the run.
 * Displays real elapsed time and active files without simulated progress stages.
 */
export function HonestWaitingPanel({ fileNames }: { fileNames: string[] }) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const isLong = elapsedSec >= 60;
  const count = fileNames.length;
  const files = `${count} ${count === 1 ? "file" : "files"}`;
  // Screen readers hear milestones (0 s, 30 s, 60 s), not every tick of the visible timer.
  const announcement = isLong
    ? "Still reading. Large files can take longer."
    : elapsedSec >= 30
      ? `Still reading ${files}, 30 seconds so far.`
      : `Reading ${files}.`;

  return (
    <section className="workpaper-sheet p-6 sm:p-8">
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <div className="space-y-2">
        <p className="font-mono text-[12px] text-muted">Processing data room</p>
        <h2 className="font-editorial text-[34px] text-ink tabular-nums sm:text-[40px]">
          {isLong
            ? "Still reading. Large files can take longer."
            : `Reading ${files}, ${formatElapsed(elapsedSec)}`}
        </h2>
        <p className="prose-measure text-[15px] text-graphite">
          Waiting for a single response from the server. Deck and update quotes are checked
          verbatim; CSVs are parsed directly by Python code.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {fileNames.map((name, idx) => (
          <div
            key={`${name}-${idx}`}
            className="relative overflow-hidden rounded-[8px] border border-rule bg-sheet-raised p-4"
          >
            <div
              aria-hidden="true"
              className="pr-scan-bar pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-ink/40"
            />
            <div className="flex items-center gap-2.5">
              <FileText className="h-4 w-4 shrink-0 text-graphite" strokeWidth={1.6} aria-hidden="true" />
              <span className="truncate text-[14px] font-medium text-ink">{name}</span>
            </div>
            <p className="mt-1.5 text-[12px] text-muted">In progress…</p>
          </div>
        ))}
      </div>
    </section>
  );
}
