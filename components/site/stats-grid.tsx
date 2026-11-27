import { StatCard } from "@/components/brand/stat-card";
import type { CohortStat } from "@/lib/content-types";

export function StatsGrid({ stats, note }: { stats: CohortStat[]; note?: string }) {
  return (
    <>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat, i) => (
          <li key={stat.label}>
            <StatCard value={stat.value} label={stat.label} color={stat.color} index={i} />
          </li>
        ))}
      </ul>
      {note && <p className="mt-8 font-mono text-[13px] text-dim">{note}</p>}
    </>
  );
}
