/** Team members, alumni profiles and the Demo Day showcase. */
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import * as s from "../../db/schema";
import { joinColumns } from "../fields";
import {
  accents,
  cohortOptions,
  defineResource,
  integer,
  linkLines,
  nullableText,
  optionalImage,
  options,
  optionalUrl,
  publishedLabel,
  required,
  slug,
  text,
  uuid,
} from "../resource";

const groups = ["host", "ta", "mentor", "guest"] as const;
const linksField = {
  name: "links",
  label: "Links",
  type: "lines",
  help: 'One per line, as "GitHub | https://github.com/name".',
} as const;

const linkText = (links: { label: string; url: string }[]) =>
  links.map((link) => joinColumns(link.label, link.url)).join("\n");

export const team = defineResource({
  key: "team",
  title: "Team",
  singular: "team member",
  canCreate: true,
  canDelete: true,
  fields: async (db) => [
    { name: "name", label: "Name", type: "text", required: true },
    { name: "roleLine", label: "Role line", type: "text", required: true },
    { name: "group", label: "Group", type: "select", options: options(groups), required: true },
    {
      name: "cohortId",
      label: "Class",
      type: "select",
      options: await cohortOptions(db),
      help: "Leave empty to show this person for every class.",
    },
    { name: "bio", label: "One-line bio", type: "textarea" },
    { name: "photoUrl", label: "Photo", type: "image" },
    {
      name: "ringColor",
      label: "Ring colour",
      type: "select",
      options: options(accents),
      required: true,
    },
    { name: "order", label: "Order", type: "number", required: true },
    linksField,
    { name: "published", label: "Published", type: "checkbox" },
  ],
  schema: z.object({
    name: required(100),
    roleLine: required(120),
    group: z.enum(groups),
    cohortId: uuid.nullable(),
    bio: text(500),
    photoUrl: optionalImage,
    ringColor: z.enum(accents),
    order: integer(0, 1000),
    links: linkLines,
    published: z.boolean(),
  }),
  list: async (db) =>
    (await db.select().from(s.teamMembers).orderBy(asc(s.teamMembers.order))).map((row) => ({
      id: row.id,
      title: row.name,
      subtitle: row.roleLine,
      status: publishedLabel(row.published),
    })),
  load: async (db, id) => {
    const row = await db.query.teamMembers.findFirst({ where: eq(s.teamMembers.id, id) });
    if (!row) return null;
    return {
      name: row.name,
      roleLine: row.roleLine,
      group: row.group,
      cohortId: row.cohortId ?? "",
      bio: row.bio,
      photoUrl: row.photoUrl ?? "",
      ringColor: row.ringColor,
      order: String(row.order),
      links: linkText(row.links),
      published: row.published,
    };
  },
  save: async (db, id, data) => {
    if (id) {
      await db.update(s.teamMembers).set(data).where(eq(s.teamMembers.id, id));
      return id;
    }
    const [row] = await db.insert(s.teamMembers).values(data).returning();
    return row!.id;
  },
  remove: async (db, id) => {
    await db.delete(s.teamMembers).where(eq(s.teamMembers.id, id));
  },
});

export const alumni = defineResource({
  key: "alumni",
  title: "Alumni",
  singular: "alumni profile",
  description: "Includes people from classes that ran before this site; no account needed.",
  canCreate: true,
  canDelete: true,
  fields: async (db) => [
    { name: "name", label: "Name", type: "text", required: true },
    {
      name: "handle",
      label: "Web address",
      type: "text",
      required: true,
      help: "The end of the link: /people/your-handle",
    },
    { name: "headline", label: "Where they are now (headline)", type: "text" },
    { name: "currentRole", label: "Current role", type: "text" },
    { name: "currentCompanyOrProject", label: "Company or project", type: "text" },
    { name: "bio", label: "Bio (Markdown)", type: "markdown" },
    { name: "photoUrl", label: "Photo", type: "image" },
    linksField,
    { name: "cohortIds", label: "Classes", type: "multiselect", options: await cohortOptions(db) },
    { name: "visible", label: "Visible", type: "checkbox" },
  ],
  schema: z.object({
    name: required(100),
    handle: slug,
    headline: text(200),
    currentRole: nullableText(120),
    currentCompanyOrProject: nullableText(120),
    bio: text(5000),
    photoUrl: optionalImage,
    links: linkLines,
    cohortIds: z.array(z.uuid()).max(50),
    visible: z.boolean(),
  }),
  list: async (db) =>
    (await db.select().from(s.alumniProfiles).orderBy(asc(s.alumniProfiles.name))).map((row) => ({
      id: row.id,
      title: row.name,
      subtitle: `/people/${row.handle}`,
      status: row.visible ? "published" : "hidden",
    })),
  load: async (db, id) => {
    const row = await db.query.alumniProfiles.findFirst({ where: eq(s.alumniProfiles.id, id) });
    if (!row) return null;
    const cohorts = await db
      .select({ id: s.alumniCohorts.cohortId })
      .from(s.alumniCohorts)
      .where(eq(s.alumniCohorts.alumniProfileId, id));
    return {
      name: row.name,
      handle: row.handle,
      headline: row.headline,
      currentRole: row.currentRole ?? "",
      currentCompanyOrProject: row.currentCompanyOrProject ?? "",
      bio: row.bio,
      photoUrl: row.photoUrl ?? "",
      links: linkText(row.links),
      cohortIds: cohorts.map((c) => c.id).sort(),
      visible: row.visible,
    };
  },
  save: async (db, id, { cohortIds, ...data }) => {
    let profileId = id;
    if (profileId) {
      await db.update(s.alumniProfiles).set(data).where(eq(s.alumniProfiles.id, profileId));
      await db.delete(s.alumniCohorts).where(eq(s.alumniCohorts.alumniProfileId, profileId));
    } else {
      const [row] = await db.insert(s.alumniProfiles).values(data).returning();
      profileId = row!.id;
    }
    if (cohortIds.length > 0) {
      await db
        .insert(s.alumniCohorts)
        .values(cohortIds.map((cohortId) => ({ alumniProfileId: profileId, cohortId })));
    }
    return profileId;
  },
  remove: async (db, id) => {
    await db.delete(s.alumniProfiles).where(eq(s.alumniProfiles.id, id));
  },
});

const placements = ["none", "winner_1", "winner_2", "winner_3", "honorable_mention"] as const;
const projectStatuses = ["draft", "submitted", "published"] as const;

export const projects = defineResource({
  key: "showcase",
  title: "Demo Day showcase",
  singular: "project",
  description: "Curate projects and winners. Only published projects are public.",
  canCreate: true,
  canDelete: true,
  fields: async (db) => [
    {
      name: "cohortId",
      label: "Class",
      type: "select",
      options: await cohortOptions(db),
      required: true,
    },
    { name: "title", label: "Title", type: "text", required: true },
    { name: "tagline", label: "Tagline", type: "text" },
    { name: "description", label: "Description (Markdown)", type: "markdown" },
    {
      name: "members",
      label: "Team members",
      type: "lines",
      help: "One name per line.",
    },
    { name: "videoUrl", label: "Video (YouTube or Loom)", type: "url" },
    { name: "githubUrl", label: "GitHub", type: "url" },
    { name: "liveUrl", label: "Live or devnet link", type: "url" },
    { name: "imageUrl", label: "Image", type: "image" },
    {
      name: "placement",
      label: "Placement",
      type: "select",
      options: options(placements),
      required: true,
    },
    { name: "colosseum", label: "Submitted to Colosseum", type: "checkbox" },
    {
      name: "status",
      label: "Status",
      type: "select",
      options: options(projectStatuses),
      required: true,
    },
  ],
  schema: z.object({
    cohortId: uuid,
    title: required(120),
    tagline: text(200),
    description: text(10_000),
    members: z.array(z.string().max(100)).max(20),
    videoUrl: optionalUrl,
    githubUrl: optionalUrl,
    liveUrl: optionalUrl,
    imageUrl: optionalImage,
    placement: z.enum(placements),
    colosseum: z.boolean(),
    status: z.enum(projectStatuses),
  }),
  list: async (db) => {
    const rows = await db
      .select({ project: s.demoProjects, cohort: s.cohorts.name })
      .from(s.demoProjects)
      .innerJoin(s.cohorts, eq(s.cohorts.id, s.demoProjects.cohortId))
      .orderBy(desc(s.cohorts.year), asc(s.demoProjects.title));
    return rows.map(({ project, cohort }) => ({
      id: project.id,
      title: project.title,
      subtitle: `${cohort}${project.placement === "none" ? "" : ` · ${project.placement.replaceAll("_", " ")}`}`,
      status: project.status,
    }));
  },
  load: async (db, id) => {
    const row = await db.query.demoProjects.findFirst({ where: eq(s.demoProjects.id, id) });
    if (!row) return null;
    const members = await db
      .select({ name: s.demoProjectMembers.displayName })
      .from(s.demoProjectMembers)
      .where(eq(s.demoProjectMembers.projectId, id))
      .orderBy(asc(s.demoProjectMembers.createdAt), asc(s.demoProjectMembers.displayName));
    return {
      cohortId: row.cohortId,
      title: row.title,
      tagline: row.tagline,
      description: row.description,
      members: members.map((m) => m.name).join("\n"),
      videoUrl: row.videoUrl ?? "",
      githubUrl: row.githubUrl ?? "",
      liveUrl: row.liveUrl ?? "",
      imageUrl: row.imageUrl ?? "",
      placement: row.placement,
      colosseum: row.colosseum,
      status: row.status,
    };
  },
  save: async (db, id, { members, ...data }) => {
    let projectId = id;
    // A member's link to a user account must survive an edit that keeps their name.
    // Namesakes are matched in order, so each keeps their own account.
    const previous = new Map<string, (string | null)[]>();
    if (projectId) {
      await db.update(s.demoProjects).set(data).where(eq(s.demoProjects.id, projectId));
      const removed = await db
        .delete(s.demoProjectMembers)
        .where(eq(s.demoProjectMembers.projectId, projectId))
        .returning();
      removed.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      for (const member of removed) {
        const sameName = previous.get(member.displayName) ?? [];
        previous.set(member.displayName, [...sameName, member.userId]);
      }
    } else {
      const [row] = await db.insert(s.demoProjects).values(data).returning();
      projectId = row!.id;
    }
    // Distinct timestamps keep the order the admin typed.
    const start = Date.now();
    if (members.length > 0) {
      await db.insert(s.demoProjectMembers).values(
        members.map((displayName, i) => ({
          projectId,
          displayName,
          userId: previous.get(displayName)?.shift() ?? null,
          createdAt: new Date(start + i),
        })),
      );
    }
    return projectId;
  },
  remove: async (db, id) => {
    await db.delete(s.demoProjects).where(eq(s.demoProjects.id, id));
  },
});
