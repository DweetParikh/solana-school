import { ProjectCard, type Project } from "@/components/brand/project-card";
import type { PublicProject } from "@/lib/db/queries/public";
import { safeImage, safeUrl } from "@/lib/urls";

export function toCardProject(project: PublicProject): Project {
  const links = [
    ["GitHub", project.githubUrl],
    ["Demo", project.liveUrl],
    ["Video", project.videoUrl],
  ] as const;
  return {
    title: project.title,
    tagline: project.tagline,
    builders: project.members.map((m) => m.name),
    imageUrl: safeImage(project.imageUrl),
    placement: project.placement,
    colosseum: project.colosseum,
    links: links.flatMap(([label, value]) => {
      const url = safeUrl(value);
      return url ? [{ label, url }] : [];
    }),
  };
}

export function ProjectGrid({ projects }: { projects: PublicProject[] }) {
  return (
    <ul className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
      {projects.map((project, i) => (
        <li key={project.id}>
          <ProjectCard project={toCardProject(project)} index={i} />
        </li>
      ))}
    </ul>
  );
}
