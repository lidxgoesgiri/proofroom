import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportWorkspace } from "@/features/report/report-workspace";

export const metadata: Metadata = {
  title: "Report — Proofroom",
  description: "Verified fact sheet, readiness report, fix list and decision log for your data room.",
};

export default function ReportPage() {
  return (
    <Suspense
      fallback={
        <div className="workpaper-container py-10 text-[15px] text-graphite">
          Loading report…
        </div>
      }
    >
      <ReportWorkspace />
    </Suspense>
  );
}
