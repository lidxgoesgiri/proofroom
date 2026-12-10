import { Suspense } from "react";
import { ReportWorkspace } from "@/features/report/report-workspace";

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
