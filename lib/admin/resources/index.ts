import type { Resource } from "../resource";
import { cohorts, homepage } from "./classes";
import { faq, posts, reviews, social, syllabus } from "./editorial";
import { alumni, projects, team } from "./people";

/** Everything editable, in sidebar order. All of it is mentor-only (SPEC §5.4). */
export const resources: Resource[] = [
  homepage,
  cohorts,
  posts,
  syllabus,
  faq,
  team,
  alumni,
  projects,
  social,
  reviews,
];

export const findResource = (key: string) => resources.find((resource) => resource.key === key);
