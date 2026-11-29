import Link from "next/link";
import { AVATAR_RINGS, borderAccent, CARD_COLORS, cycle } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";

export type Alumnus = {
  handle: string;
  name: string;
  /** "Where are they now" */
  headline: string;
  cohorts: string[];
  photoUrl?: string | null;
  isWinner?: boolean;
};

export function AlumniCard({ alumnus, index = 0 }: { alumnus: Alumnus; index?: number }) {
  return (
    <Link
      href={`/people/${alumnus.handle}`}
      className={cn(
        "flex h-full gap-3.5 rounded-2xl border-2 bg-bg-raised p-4 shadow-card transition-[translate] hover:-translate-y-0.5",
        borderAccent[cycle(CARD_COLORS, index)],
      )}
    >
      <Avatar name={alumnus.name} src={alumnus.photoUrl} ring={cycle(AVATAR_RINGS, index)} />
      <span className="min-w-0">
        <b className="block leading-tight">{alumnus.name}</b>
        <span className="block text-sm text-muted">{alumnus.headline}</span>
        <span className="mt-1 block font-mono text-xs text-muted">
          {alumnus.cohorts.join(" · ")}
        </span>
        {alumnus.isWinner && (
          <span className="mt-1 block font-mono text-[11px] tracking-[0.12em] text-yellow uppercase">
            ★ Demo Day winner
          </span>
        )}
      </span>
    </Link>
  );
}
