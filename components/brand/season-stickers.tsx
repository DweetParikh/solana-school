import type { Season } from "@/lib/palette";
import { cn } from "@/lib/utils";
import {
  ClassBlob,
  CodeSnippet,
  FlakeSticker,
  LeafSticker,
  OrbSticker,
  SparkSticker,
  SquiggleSticker,
  VolumeSticker,
} from "./stickers";

const seasonal: Record<Season, typeof LeafSticker> = {
  fall: LeafSticker,
  winter: FlakeSticker,
  spring: SparkSticker,
  summer: SparkSticker,
};

/** [position and size classes, animation delay] */
const HERO_SPOTS = [
  ["top-[58%] left-[1%] w-20 sm:w-24", "-1s"],
  ["top-[30%] right-[1%] w-14 sm:w-[74px]", "-3s"],
  ["right-[20%] bottom-[6%] w-11 sm:w-[60px]", "-5s"],
  ["top-[3%] left-[37%] w-11 sm:w-[58px]", "-2s"],
] as const;

const CORNER_SPOTS = [
  ["top-0 left-0 w-[55%]", "0s"],
  ["top-[42%] left-[55%] w-[35%]", "-3s"],
  ["top-[60%] left-[10%] w-[27%]", "-5s"],
] as const;

/** Decorative sticker art, chosen by `cohort.theme.season`. */
export function SeasonStickers({
  season,
  variant = "hero",
  label,
  className,
}: {
  season: Season;
  variant?: "hero" | "corner";
  /** Text on the green blob (hero variant). */
  label?: string;
  className?: string;
}) {
  const Sticker = seasonal[season];
  const spots = variant === "hero" ? HERO_SPOTS : CORNER_SPOTS;

  return (
    <div
      aria-hidden="true"
      data-season={season}
      className={cn(
        "pointer-events-none relative select-none",
        variant === "hero" ? "mx-auto h-[380px] w-full max-w-[560px] sm:h-[520px]" : "size-[200px]",
        className,
      )}
    >
      {variant === "hero" && (
        <>
          <SquiggleSticker className="absolute top-[2%] left-[2%] w-[46%] -rotate-8" />
          <CodeSnippet className="absolute top-[2%] right-[2%] hidden text-[#8a8a8a] sm:block" />
          {label && (
            <ClassBlob
              label={label}
              className="absolute top-[36%] left-[6%] w-[84%] -rotate-[2.5deg]"
            />
          )}
          <VolumeSticker className="absolute bottom-[2%] left-[3%] hidden sm:block" />
          <OrbSticker className="absolute right-[3%] bottom-[3%] scale-75 sm:scale-100" />
        </>
      )}
      {spots.map(([position, delay]) => (
        <Sticker
          key={position}
          className={`absolute animate-bob ${position}`}
          style={{ animationDelay: delay }}
        />
      ))}
    </div>
  );
}
