import Image from "next/image";
import { borderAccent, cycle, REVIEW_BORDERS, TILTS, type Accent } from "@/lib/palette";
import { cn } from "@/lib/utils";

export type Placement = "winner_1" | "winner_2" | "winner_3" | "honorable_mention" | "none";

const placements: Record<Exclude<Placement, "none">, { label: string; color: Accent }> = {
  winner_1: { label: "1st place", color: "yellow" },
  winner_2: { label: "2nd place", color: "green" },
  winner_3: { label: "3rd place", color: "orange" },
  honorable_mention: { label: "Honorable mention", color: "purple" },
};

export type Project = {
  title: string;
  tagline: string;
  builders: string[];
  imageUrl?: string | null;
  placement?: Placement;
  colosseum?: boolean;
  links?: { label: string; url: string }[];
};

export function ProjectCard({ project, index = 0 }: { project: Project; index?: number }) {
  const place =
    project.placement && project.placement !== "none" ? placements[project.placement] : null;

  return (
    <article
      className={cn(
        "flex h-full flex-col rounded-[20px] border-[3px] bg-bg-raised p-6 shadow-card",
        borderAccent[place?.color ?? cycle(REVIEW_BORDERS, index)],
        cycle(TILTS, index),
      )}
    >
      {project.imageUrl && (
        <Image
          src={project.imageUrl}
          alt=""
          width={640}
          height={360}
          className="mb-4 aspect-video w-full rounded-lg object-cover"
        />
      )}
      {place && <p className="mb-2 font-display text-4xl text-cream uppercase">{place.label}</p>}
      <h3 className="font-display text-[26px] leading-tight uppercase">{project.title}</h3>
      {project.builders.length > 0 && (
        <p className="mt-1 font-mono text-xs tracking-[0.06em] text-green uppercase">
          by {project.builders.join(", ")}
        </p>
      )}
      <p className="mt-3 mb-4 text-muted">{project.tagline}</p>
      <ul className="mt-auto flex flex-wrap items-center gap-2.5">
        {project.links?.map((link) => (
          <li key={link.label}>
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-full border-2 border-line px-3.5 py-1.5 font-mono text-xs tracking-[0.08em] uppercase hover:border-green hover:text-green"
            >
              {link.label}
            </a>
          </li>
        ))}
        {project.colosseum && (
          <li className="font-mono text-xs tracking-[0.08em] text-purple-light uppercase">
            → Colosseum
          </li>
        )}
      </ul>
    </article>
  );
}
