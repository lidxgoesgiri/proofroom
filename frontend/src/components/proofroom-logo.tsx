import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Official Proofroom brand mark (aspect ratio 967:630).
 * Switches between dark-mode alabaster/emerald and light-mode navy/forest assets
 * purely via CSS `[data-theme]` rules for zero hydration flicker.
 */
export function ProofroomLogo({
  size = "md",
  className,
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const width = size === "sm" ? 28 : 37;
  const height = size === "sm" ? 18 : 24;

  return (
    <span
      className={cn("inline-flex shrink-0 items-center select-none", className)}
      aria-hidden="true"
    >
      <Image
        src="/logo-proofroom-dark.png"
        alt=""
        width={width}
        height={height}
        priority
        className="pr-logo-dark h-auto w-auto object-contain"
        style={{ width, height }}
      />
      <Image
        src="/logo-proofroom.png"
        alt=""
        width={width}
        height={height}
        priority
        className="pr-logo-light h-auto w-auto object-contain"
        style={{ width, height }}
      />
    </span>
  );
}
