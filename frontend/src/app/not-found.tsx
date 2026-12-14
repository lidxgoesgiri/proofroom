import type { Metadata } from "next";
import Link from "next/link";
import { SiteNavbar } from "@/components/site-navbar";

export const metadata: Metadata = {
  title: "Page not found — Proofroom",
  description: "There is no Proofroom page at this address.",
};

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col bg-sheet text-ink">
      <SiteNavbar context="not-found" />
      <main className="flex-1 py-12 md:py-16">
        <div className="workpaper-container">
          <section className="workpaper-sheet max-w-xl space-y-4 p-6 sm:p-8">
            <p className="font-mono text-[12.5px] text-muted">404</p>
            <h1 className="font-editorial text-[36px] text-ink sm:text-[42px]">Page not found</h1>
            <p className="prose-measure text-[15.5px] text-graphite">
              There is no page at this address. A run and its decisions stay in this browser tab, so nothing you
              entered is lost.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/"
                className="pr-pressable inline-flex min-h-[40px] items-center justify-center rounded-full border border-ink bg-ink px-5 py-2 text-[14px] font-medium text-sheet no-underline"
              >
                Back to home
              </Link>
              <Link
                href="/workspace"
                className="pr-pressable pr-hover-ink pr-hover-surface inline-flex min-h-[40px] items-center justify-center rounded-full border border-rule bg-paper px-5 py-2 text-[14px] font-medium text-ink no-underline"
              >
                Open Workspace
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
