import { borderAccent, CARD_COLORS, cycle, textAccent, TILTS, type Accent } from "@/lib/palette";
import { cn } from "@/lib/utils";

export function StatCard({
  value,
  label,
  index = 0,
  color = cycle(CARD_COLORS, index),
  // The number is shown in the border's colour.
  border = color,
  className,
}: {
  value: string;
  label: string;
  index?: number;
  border?: Accent;
  color?: Accent;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "h-full rounded-2xl border-[3px] bg-bg-raised p-6 shadow-card",
        borderAccent[border],
        cycle(TILTS, index),
        className,
      )}
    >
      <p
        className={cn(
          "font-display text-[clamp(3.5rem,7vw,5.25rem)] leading-none",
          textAccent[color],
        )}
      >
        {value}
      </p>
      <p className="mt-2.5 text-lg leading-tight font-bold">{label}</p>
    </div>
  );
}
