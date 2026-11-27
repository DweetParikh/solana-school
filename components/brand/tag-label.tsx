import { cn } from "@/lib/utils";

/** Tilted yellow tape label. */
export function TagLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-block -rotate-2 bg-yellow px-4 py-2.5 font-mono text-xs font-semibold tracking-[0.14em] text-bg-deep uppercase shadow-hard",
        className,
      )}
    >
      {children}
    </span>
  );
}
