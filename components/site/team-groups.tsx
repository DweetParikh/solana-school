import { BrushHeading } from "@/components/brand/brush-heading";
import { TeamCard } from "@/components/brand/team-card";
import type { getTeam } from "@/lib/data/public";
import { safeImage } from "@/lib/urls";

type Member = Awaited<ReturnType<typeof getTeam>>[number];

const groups: { title: string; includes: Member["group"][] }[] = [
  { title: "Your hosts", includes: ["host", "mentor"] },
  { title: "Teaching assistants", includes: ["ta"] },
  { title: "Guest lecturers", includes: ["guest"] },
];

export function TeamCards({
  members,
  highlightFirst = true,
}: {
  members: Member[];
  highlightFirst?: boolean;
}) {
  return (
    <div className="space-y-7">
      {members.map((member, i) => (
        <TeamCard
          key={member.id}
          index={i}
          highlight={highlightFirst && i === 0}
          name={member.name}
          roleLine={member.roleLine}
          bio={member.bio}
          ring={member.ringColor}
          photoUrl={safeImage(member.photoUrl)}
        />
      ))}
    </div>
  );
}

/** "Your hosts", "Teaching assistants" and (if any) guests, each under a brush heading. */
export function TeamGroups({ members }: { members: Member[] }) {
  return (
    <div className="space-y-16">
      {groups.map(({ title, includes }, groupIndex) => {
        const inGroup = members.filter((m) => includes.includes(m.group));
        if (inGroup.length === 0) return null;
        return (
          <div key={title}>
            <BrushHeading>{title}</BrushHeading>
            <div className="mt-11">
              <TeamCards members={inGroup} highlightFirst={groupIndex === 0} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
