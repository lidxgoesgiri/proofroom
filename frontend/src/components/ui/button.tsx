import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  [
    "pr-pressable inline-flex items-center justify-center gap-2 rounded-[5px] font-medium",
    "min-h-[44px] px-4 py-2.5 text-[16px] leading-none",
    "cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
  ],
  {
    variants: {
      variant: {
        primary: "bg-ink text-paper border border-ink",
        secondary: "bg-paper text-ink border border-field pr-hover-ink pr-hover-surface",
        ghost: "bg-transparent text-ink border border-transparent pr-hover-surface",
        tick: "bg-tick text-paper border border-tick",
      },
      size: {
        default: "min-h-[44px] px-5 py-2.5 text-[16px]",
        sm: "min-h-[44px] px-3.5 py-2 text-[14px]",
        lg: "min-h-[48px] px-6 py-3 text-[16px]",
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
