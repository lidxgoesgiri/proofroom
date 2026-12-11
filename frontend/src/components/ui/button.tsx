import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  [
    "pr-pressable inline-flex items-center justify-center gap-2 font-medium",
    "leading-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-40",
  ],
  {
    variants: {
      variant: {
        primary: "rounded-full bg-ink text-sheet border border-ink",
        secondary:
          "rounded-full bg-paper text-ink border border-rule pr-hover-ink pr-hover-surface",
        ghost:
          "rounded-full bg-transparent text-graphite border border-transparent pr-hover-surface hover:text-ink",
        tick: "rounded-full bg-tick text-sheet border border-tick font-semibold",
        subtle:
          "rounded-[8px] bg-sheet-raised text-ink border border-rule pr-hover-ink",
      },
      size: {
        default: "min-h-[40px] px-4 py-2 text-[14px]",
        sm: "min-h-[36px] px-3.5 py-1.5 text-[13px]",
        lg: "min-h-[46px] px-6 py-3 text-[15px]",
        icon: "h-9 w-9 p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);

Button.displayName = "Button";
