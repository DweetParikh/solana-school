import { cycle, MARQUEE_COLORS, textAccent } from "@/lib/palette";
import { cn } from "@/lib/utils";

/** Endless phrase strip. Screen readers get the phrases once; the animation is decorative. */
export function Marquee({ phrases, className }: { phrases: string[]; className?: string }) {
  if (phrases.length === 0) return null;
  // Two identical halves (so -50% loops seamlessly), each wide enough for large screens.
  const repeats = Math.max(2, Math.ceil(12 / phrases.length));
  const half = Array.from({ length: repeats }, () => phrases).flat();

  return (
    <div
      className={cn(
        "overflow-hidden border-y-2 border-season bg-bg-deep whitespace-nowrap",
        className,
      )}
    >
      <p className="sr-only">{phrases.join(". ")}</p>
      <div className="flex w-max animate-marquee" aria-hidden="true">
        {[0, 1].map((copy) => (
          <div
            key={copy}
            className="flex items-center py-3.5 font-display text-[26px] tracking-[0.02em] uppercase"
          >
            {half.map((phrase, i) => (
              <span key={i} className="flex items-center">
                <span className={textAccent[cycle(MARQUEE_COLORS, i % phrases.length)]}>
                  {phrase}
                </span>
                <span className="mx-7 text-xl text-cream">✦</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
