import type { Accent } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";

export type TeamCardProps = {
  name: string;
  roleLine: string;
  bio: string;
  photoUrl?: string | null;
  ring?: Accent;
  /** Position in its group: drives the stagger and tilt. */
  index?: number;
  highlight?: boolean;
};

/** Orientation-deck style card. */
export function TeamCard({
  name,
  roleLine,
  bio,
  photoUrl,
  ring = "purple",
  index = 0,
  highlight = false,
}: TeamCardProps) {
  return (
    <article
      className={cn(
        "flex max-w-[860px] flex-col items-center gap-5 rounded-xl border-[1.5px] bg-bg-raised p-6 text-center shadow-card sm:flex-row sm:px-7 sm:text-left",
        highlight ? "border-green" : "border-cream",
        index % 2 === 0 ? "sm:mr-24 sm:-rotate-[0.6deg]" : "sm:ml-24 sm:rotate-[0.6deg]",
      )}
    >
      <Avatar name={name} src={photoUrl} ring={ring} size={88} />
      <div>
        <h3 className="font-display text-[28px] leading-tight uppercase">{name}</h3>
        <p className="mt-1 mb-2 font-mono text-xs tracking-[0.2em] text-green uppercase">
          {roleLine}
        </p>
        <p className="text-muted">{bio}</p>
      </div>
    </article>
  );
}
