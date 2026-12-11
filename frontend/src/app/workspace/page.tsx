import type { Metadata } from "next";
import { WorkspacePageView } from "@/features/workspace/upload-workspace";

export const metadata: Metadata = {
  title: "Workspace — Proofroom",
  description: "Upload your cap table, financial model, pitch deck, and investor updates to run tie-out checks.",
};

export default function WorkspacePage() {
  return <WorkspacePageView />;
}
