import { splitHighlight } from "@/lib/headline";
import { cn } from "@/lib/utils";

/** Huge condensed headline: cream words plus one green highlight. "\n" forces a line break. */
export function DisplayHeadline({
  text,
  highlight,
  size = "hero",
  as: Heading = "h1",
  className,
}: {
  text: string;
  highlight?: string;
  size?: "hero" | "page";
  as?: "h1" | "h2" | "p";
  className?: string;
}) {
  return (
    <Heading
      className={cn(
        "font-display leading-[0.93] text-cream uppercase",
        size === "hero" ? "text-[clamp(3.5rem,9.6vw,8rem)]" : "text-[clamp(3.1rem,8vw,6.5rem)]",
        className,
      )}
    >
      {text.split("\n").map((line, i) => {
        const { before, match, after } = splitHighlight(line, highlight);
        return (
          <span key={i} className="block">
            {before}
            {match && <em className="text-green not-italic">{match}</em>}
            {after}{" "}
          </span>
        );
      })}
    </Heading>
  );
}
