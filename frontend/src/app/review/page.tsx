import type { Metadata } from "next";
import { ReviewWorkspace } from "@/features/review/review-workspace";

export const metadata: Metadata = {
  title: "Review — Proofroom",
  description: "Decide every conflicting number with primary evidence before the export gate unlocks.",
};

export default function ReviewPage() {
  return <ReviewWorkspace />;
}
