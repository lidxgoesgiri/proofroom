import { type HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-[1.35] whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "border-rule bg-sheet-raised text-graphite",
        ink: "border-ink bg-ink text-sheet",
        redline: "border-redline/30 bg-redline-tint text-redline",
        tick: "border-tick/30 bg-tick-tint text-tick",
        highlight: "border-rule bg-highlight text-ink",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
