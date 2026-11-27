/** The application form (SPEC §6.1). Shared by the page, the server and the review queue. */
import { z } from "zod";

export const experienceLevels = {
  new: "New to programming",
  some: "Some programming experience",
  professional: "Professional developer",
} as const;

type Level = keyof typeof experienceLevels;
const levels = Object.keys(experienceLevels) as [Level, ...Level[]];

export type ApplicationField = {
  name: keyof ApplicationAnswers;
  label: string;
  type: "text" | "email" | "textarea" | "select" | "checkbox";
  optional?: boolean;
  help?: string;
  maxLength?: number;
};

const line = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters`);
const requiredLine = (max: number) => line(max).min(1, "This is required");

/** The name is used to greet people in email, so it can't carry a web address. */
const noLinks = (value: string) => !/:\/\/|www\.|\//i.test(value);

const shape = {
  name: requiredLine(80).refine(noLinks, "Enter just your name"),
  email: line(254).toLowerCase().pipe(z.email("Enter a valid email address")),
  xHandle: line(30)
    .transform((value) => value.replace(/^@/, ""))
    .pipe(z.string().regex(/^[A-Za-z0-9_]{0,15}$/, "That isn't a valid X handle")),
  country: requiredLine(60),
  timezone: requiredLine(60),
  experienceLevel: z.enum(levels, "Choose one"),
  solanaExperience: requiredLine(1500),
  links: line(1000),
  why: requiredLine(2000),
  build: requiredLine(2000),
  discordUsername: requiredLine(40),
  commitment: z.literal(true, "You need to agree to this to apply"),
};

export const applicationSchema = z.object(shape);
export type ApplicationAnswers = z.input<typeof applicationSchema>;

export const applicationFields: ApplicationField[] = [
  { name: "name", label: "Your name", type: "text", maxLength: 80 },
  { name: "email", label: "Email", type: "email", maxLength: 254, help: "We send decisions here." },
  { name: "xHandle", label: "X handle", type: "text", optional: true, maxLength: 30 },
  { name: "country", label: "Country", type: "text", maxLength: 60 },
  {
    name: "timezone",
    label: "Timezone",
    type: "text",
    maxLength: 60,
    help: 'For example "Asia/Kolkata".',
  },
  { name: "experienceLevel", label: "Experience level", type: "select" },
  {
    name: "solanaExperience",
    label: "Your Solana and Rust experience",
    type: "textarea",
    maxLength: 1500,
    help: "“None yet” is a fine answer.",
  },
  {
    name: "links",
    label: "Links to your portfolio or projects",
    type: "textarea",
    optional: true,
    maxLength: 1000,
  },
  { name: "why", label: "Why do you want to join?", type: "textarea", maxLength: 2000 },
  { name: "build", label: "What do you want to build?", type: "textarea", maxLength: 2000 },
  { name: "discordUsername", label: "Discord username", type: "text", maxLength: 40 },
  {
    name: "commitment",
    label: "I'll attend the sessions, and I understand Demo Day attendance is required.",
    type: "checkbox",
  },
];

/** What the form holds: strings, plus the commitment tick. */
export type ApplicationValues = Record<string, string | boolean>;

export function readApplicationForm(data: FormData): ApplicationValues {
  return Object.fromEntries(
    applicationFields.map((field) => {
      if (field.type === "checkbox") return [field.name, data.get(field.name) === "on"];
      const value = data.get(field.name);
      return [field.name, typeof value === "string" ? value.replace(/\r\n/g, "\n") : ""];
    }),
  );
}

export type ApplicationErrors = Record<string, string>;

/** A draft may be incomplete, but nothing may be longer than the form allows. */
export function checkDraft(values: ApplicationValues) {
  const errors: ApplicationErrors = {};
  for (const { name, maxLength } of applicationFields) {
    const value = values[name];
    if (maxLength && typeof value === "string" && value.length > maxLength) {
      errors[name] = `Keep this under ${maxLength} characters`;
    }
  }
  return errors;
}
