import { cn } from "@/lib/utils";

/** Section title painted on a green brush blob. */
export function BrushHeading({
  children,
  as: Heading = "h2",
  size = "md",
  className,
}: {
  children: React.ReactNode;
  as?: "h1" | "h2" | "h3";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <div className={cn("brush", className)}>
      <Heading
        className={cn(
          "font-display leading-[1.02] tracking-[0.01em] text-white uppercase [text-shadow:3px_3px_0_rgb(0_0_0/0.28)]",
          size === "sm" && "text-2xl",
          size === "md" && "text-[clamp(2.1rem,5vw,3.6rem)]",
          size === "lg" && "text-[clamp(2.4rem,6.4vw,5.25rem)]",
        )}
      >
        {children}
      </Heading>
    </div>
  );
}
