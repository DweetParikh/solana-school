/**
 * The Solana Foundation logo (UI_PROMPT §1). Never recolour, stretch, rotate or add
 * effects to it, and keep clear space around it at least as tall as the "≡" mark, which
 * is the logo's own height.
 *
 * The supplied files are 223×36, so they're a little soft on high-resolution screens.
 * Swap in SVG files here when there are some.
 */
import Image from "next/image";
import { cn } from "@/lib/utils";

export function FoundationLogo({
  variant = "white",
  className = "h-6 lg:h-7",
}: {
  /** White on dark backgrounds, black on light ones. */
  variant?: "white" | "black";
  /** Set the height only: the width follows, so it's never stretched. */
  className?: string;
}) {
  return (
    <Image
      src={`/brand/solana-foundation-logo-${variant}.png`}
      alt="Solana Foundation"
      width={223}
      height={36}
      loading="eager"
      // Serve the original: resizing could only soften it.
      unoptimized
      className={cn("w-auto max-w-none", className)}
    />
  );
}
