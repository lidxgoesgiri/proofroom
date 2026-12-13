import { cn } from "@/lib/utils";

export type SourceCode = "A" | "B" | "C" | "D";

export const SOURCE_DESCRIPTIONS: Record<SourceCode, string> = {
  A: "Deck",
  B: "Cap table",
  C: "Financial model",
  D: "Investor updates",
};

/**
 * Source letter A–D enclosed in a workpaper tie-out circle.
 */
export function SourceBadge({
  code,
  className,
  size = "sm",
  ringRef,
}: {
  code: SourceCode;
  className?: string;
  size?: "sm" | "md";
  ringRef?: React.Ref<SVGCircleElement>;
}) {
  const dim = size === "md" ? 28 : 22;
  const r = size === "md" ? 12 : 9.5;
  const cx = dim / 2;

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center font-condensed font-semibold tabular-nums text-ink select-none",
        size === "md" ? "h-7 w-7 text-[13px]" : "h-[22px] w-[22px] text-[12px]",
        className,
      )}
      title={`Source ${code}: ${SOURCE_DESCRIPTIONS[code]}`}
    >
      <svg
        width={dim}
        height={dim}
        viewBox={`0 0 ${dim} ${dim}`}
        className="absolute inset-0"
        aria-hidden="true"
      >
        <circle
          ref={ringRef}
          cx={cx}
          cy={cx}
          r={r}
          fill="var(--color-paper)"
          stroke="var(--color-ink)"
          strokeWidth="1.4"
        />
      </svg>
      <span className="relative leading-none">{code}</span>
    </span>
  );
}

/**
 * Thin graphite checkmark — quote verified verbatim by code.
 */
export function QuoteVerifiedMark({
  className,
  strokeRef,
}: {
  className?: string;
  strokeRef?: React.Ref<SVGPathElement>;
}) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      className={cn("inline-block shrink-0 text-graphite", className)}
      aria-hidden="true"
    >
      <path
        ref={strokeRef}
        d="M3 8.5L6.4 11.8L13 4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Hand-precision redline oval encircling a conflicting figure.
 */
export function RedlineCircle({
  className,
  pathRef,
}: {
  className?: string;
  pathRef?: React.Ref<SVGPathElement>;
}) {
  return (
    <svg
      viewBox="0 0 120 46"
      fill="none"
      preserveAspectRatio="none"
      className={cn("pointer-events-none absolute -inset-x-2 -inset-y-1.5 h-[calc(100%+12px)] w-[calc(100%+16px)] text-redline", className)}
      aria-hidden="true"
    >
      <path
        ref={pathRef}
        d="M14 9 C38 2, 92 2, 109 12 C119 19, 117 34, 98 40 C70 46, 26 44, 10 34 C1 27, 4 14, 21 8"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Redline connector with ≠ symbol marking two disagreeing figures.
 */
export function ConflictInequalityMark({
  className,
  size = 22,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={cn("inline-block shrink-0 text-redline", className)}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.6" fill="var(--color-paper)" />
      <path
        d="M7.5 10H16.5M7.5 14H16.5M14.5 7.2L9.5 16.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Bold tick-green checkmark in circle — exclusively marks founder decisions.
 * Only a human decision turns any element green.
 */
export function FounderTickMark({
  className,
  size = 22,
  circleRef,
  checkRef,
}: {
  className?: string;
  size?: number;
  circleRef?: React.Ref<SVGCircleElement>;
  checkRef?: React.Ref<SVGPathElement>;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={cn("inline-block shrink-0 text-tick", className)}
      aria-hidden="true"
    >
      <circle
        ref={circleRef}
        cx="12"
        cy="12"
        r="10"
        fill="var(--color-tick-tint)"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        ref={checkRef}
        d="M7.4 12.4L10.6 15.5L16.8 8.8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Padlock icon for the export gate. Shackle lifts smoothly once unlocked.
 */
export function ExportGateLock({
  unlocked,
  className,
  size = 24,
}: {
  unlocked: boolean;
  className?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={cn(
        "inline-block shrink-0",
        unlocked ? "text-tick" : "text-ink",
        className,
      )}
      aria-hidden="true"
    >
      <path
        data-unlocked={unlocked ? "true" : "false"}
        className="pr-padlock-shackle"
        d="M8 10.5V7.5C8 5.29 9.79 3.5 12 3.5C14.21 3.5 16 5.29 16 7.5V10.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <rect
        x="5"
        y="10.5"
        width="14"
        height="10"
        rx="2"
        fill={unlocked ? "var(--color-tick-tint)" : "var(--color-paper)"}
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle cx="12" cy="15.5" r="1.4" fill="currentColor" />
    </svg>
  );
}

/**
 * Audit workpaper tick-mark legend placed in the right margin on desktop
 * and beneath the document on mobile.
 */
export function TickmarkLegend({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <aside
      aria-label="Tie-out mark legend"
      className={cn(
        "rounded-[12px] border border-rule bg-paper",
        compact ? "p-4" : "p-5",
        className,
      )}
    >
      <p className="font-display text-[16px] font-semibold text-ink">
        Tie-out legend
      </p>
      <dl className={cn("mt-3 space-y-2.5 text-[13px] leading-[1.4] text-graphite", compact && "space-y-2")}>
        <div className="flex items-start gap-2.5">
          <dt className="flex shrink-0 items-center gap-0.5 pt-0.5">
            <SourceBadge code="A" />
            <span className="text-graphite" aria-hidden="true">–</span>
            <SourceBadge code="D" />
          </dt>
          <dd className="min-w-0">
            Source: A deck, B cap table, C financial model, D investor updates
          </dd>
        </div>
        <div className="flex items-start gap-2.5">
          <dt className="flex w-7 shrink-0 justify-center pt-0.5">
            <QuoteVerifiedMark />
          </dt>
          <dd className="min-w-0">Quote matches source verbatim, checked by code</dd>
        </div>
        <div className="flex items-start gap-2.5">
          <dt className="flex w-7 shrink-0 justify-center pt-0.5">
            <span className="relative inline-block px-1 text-[11px] font-semibold tabular-nums text-redline">
              42
              <RedlineCircle />
            </span>
          </dt>
          <dd className="min-w-0">Figure disagrees with another source</dd>
        </div>
        <div className="flex items-start gap-2.5">
          <dt className="flex w-7 shrink-0 justify-center pt-0.5">
            <ConflictInequalityMark size={18} />
          </dt>
          <dd className="min-w-0">Two values for the same fact</dd>
        </div>
        <div className="flex items-start gap-2.5">
          <dt className="flex w-7 shrink-0 justify-center pt-0.5">
            <FounderTickMark size={18} />
          </dt>
          <dd className="min-w-0">Decided by founder with evidence</dd>
        </div>
        <div className="flex items-start gap-2.5">
          <dt className="flex w-7 shrink-0 justify-center pt-0.5">
            <ExportGateLock unlocked={false} size={18} />
          </dt>
          <dd className="min-w-0">Export gate — unlocks when critical conflicts hit&nbsp;0</dd>
        </div>
      </dl>
    </aside>
  );
}
