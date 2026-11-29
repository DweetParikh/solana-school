import { splitHighlight } from "@/lib/headline";
import { cn } from "@/lib/utils";

/** Huge condensed headline: cream words plus one green highlight. "\n" forces a line break. */
export function DisplayHeadline({
  text,
  highlight,
  highlightStyle = "green",
  size = "hero",
  as: Heading = "h1",
  className,
}: {
  text: string;
  highlight?: string;
  /** "gradient" is for at most one headline on a page. */
  highlightStyle?: "green" | "gradient";
  size?: "hero" | "page";
  as?: "h1" | "h2" | "p";
  className?: string;
}) {
  return (
    <Heading
      className={cn(
        "font-poster leading-[0.93] text-cream uppercase",
        size === "hero" ? "text-[clamp(3.5rem,9.6vw,8rem)]" : "text-[clamp(3.1rem,8vw,6.5rem)]",
        className,
      )}
    >
      {text.split("\n").map((line, i) => {
        const { before, match, after } = splitHighlight(line, highlight);
        return (
          <span key={i} className="block">
            {before}
            {match && (
              <em
                className={cn(
                  "not-italic",
                  highlightStyle === "gradient"
                    ? "bg-sol-gradient bg-clip-text text-transparent"
                    : "text-green",
                )}
              >
                {match}
              </em>
            )}
            {after}{" "}
          </span>
        );
      })}
    </Heading>
  );
}
