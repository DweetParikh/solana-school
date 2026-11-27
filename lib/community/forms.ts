/** The fields of the forms students and alumni fill in. */
import type { Field, Option } from "../admin/fields";

export const reviewFields: Field[] = [
  { name: "authorName", label: "Name to show", type: "text", required: true },
  {
    name: "body",
    label: "Your review",
    type: "textarea",
    required: true,
    help: "20 to 1000 characters. Plain text.",
  },
];

export const profileFields: Field[] = [
  { name: "name", label: "Name", type: "text", required: true },
  {
    name: "handle",
    label: "Web address",
    type: "text",
    required: true,
    help: "Lowercase letters, numbers and hyphens: /people/your-address",
  },
  { name: "headline", label: "Where you are now (headline)", type: "text" },
  { name: "currentRole", label: "Current role", type: "text" },
  { name: "currentCompanyOrProject", label: "Company or project", type: "text" },
  { name: "bio", label: "Bio (Markdown)", type: "markdown" },
  {
    name: "links",
    label: "Links",
    type: "lines",
    help: 'One per line, as "GitHub | https://github.com/name".',
  },
  { name: "visible", label: "Show my profile on the People page", type: "checkbox" },
];

export const projectFields = (teammates: Option[]): Field[] => [
  { name: "title", label: "Project title", type: "text", required: true },
  { name: "tagline", label: "One-line summary", type: "text" },
  { name: "description", label: "Description (Markdown)", type: "markdown" },
  {
    name: "videoUrl",
    label: "Demo video",
    type: "url",
    help: "A YouTube or Loom link.",
  },
  { name: "githubUrl", label: "GitHub repository", type: "url" },
  { name: "liveUrl", label: "Devnet or live link", type: "url" },
  { name: "teammateIds", label: "Teammates", type: "multiselect", options: teammates },
];
