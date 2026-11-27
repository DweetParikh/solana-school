import { cn } from "@/lib/utils";
import { PillButton } from "./pill-button";

const colors = {
  green: { card: "bg-neon-green", shelf: "from-neon-green/55" },
  purple: { card: "bg-neon-purple", shelf: "from-neon-purple/55" },
  cream: { card: "bg-cream", shelf: "from-cream/40" },
};

/** solana.com-style solid card with an angled "shelf" under it. Homepage only. */
export function NeonCTA({
  title,
  cta,
  href,
  color = "green",
  disabled = false,
}: {
  title: string;
  cta: string;
  href: string;
  color?: keyof typeof colors;
  disabled?: boolean;
}) {
  return (
    <div className="relative flex h-full flex-col pb-8">
      <div
        className={cn(
          "relative z-10 flex flex-1 flex-col items-start justify-between gap-10 rounded-2xl p-6",
          colors[color].card,
        )}
      >
        <h3 className="text-[clamp(1.9rem,3.2vw,2.75rem)] leading-[1.05] font-semibold tracking-tight text-bg-deep">
          {title}
        </h3>
        <PillButton href={href} variant="black" size="sm" disabled={disabled}>
          <span aria-hidden="true">↘</span> {cta}
        </PillButton>
      </div>
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-x-0 bottom-0 h-10 bg-linear-to-b to-transparent [clip-path:polygon(0_0,100%_0,95%_100%,5%_100%)]",
          colors[color].shelf,
        )}
      />
    </div>
  );
}
