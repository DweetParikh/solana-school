/** The shape every editable content type has, and shared validation rules. */
import { z } from "zod";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { safeImage, safeUrl } from "../urls";
import { splitColumns, type Field, type FormValues, type Option } from "./fields";

export type ListItem = { id: string; title: string; subtitle?: string; status?: string };

export type Resource<T = unknown> = {
  key: string;
  title: string;
  singular: string;
  description?: string;
  /** One record, with the id "main". */
  singleton?: boolean;
  /** Changes can be saved and previewed before they go live. */
  drafts?: boolean;
  canCreate?: boolean;
  canDelete?: boolean;
  fields: (db: Db) => Promise<Field[]>;
  schema: z.ZodType<T>;
  list: (db: Db) => Promise<ListItem[]>;
  load: (db: Db, id: string) => Promise<FormValues | null>;
  save: (db: Db, id: string | null, data: T, actorId: string) => Promise<string>;
  remove?: (db: Db, id: string) => Promise<void>;
};

/** Keeps each definition's `data` typed while the registry stores them together. */
export const defineResource = <T>(resource: Resource<T>) => resource as unknown as Resource;

export const required = (max = 200) =>
  z.string("Required").min(1, "Required").max(max, `Keep it under ${max} characters`);

/** Blank form fields arrive as null; text columns store "". */
export const text = (max = 20_000) =>
  z
    .string()
    .max(max, `Keep it under ${max} characters`)
    .nullable()
    .transform((value) => value ?? "");

export const nullableText = (max = 500) => z.string().max(max).nullable();

export const integer = (min: number, max: number) =>
  z
    .number("Enter a number")
    .int("Use a whole number")
    .min(min, `At least ${min}`)
    .max(max, `At most ${max}`);

export const slug = z
  .string("Required")
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens");

export const optionalUrl = z
  .string()
  .max(500)
  .nullable()
  .refine((value) => value === null || safeUrl(value) !== null, "Enter a full http(s) address");

export const optionalImage = z
  .string()
  .max(500)
  .nullable()
  .refine(
    (value) => value === null || safeImage(value) !== null,
    "Upload an image, or use a public Supabase Storage address",
  );

export const uuid = z.uuid("Choose one");
export const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .nullable();
export const dateTime = z.date("Enter a valid date and time").nullable();

export const accents = ["cream", "green", "yellow", "orange", "purple"] as const;

export const linkLines = z.array(z.string()).transform((lines, ctx) =>
  lines.map((line) => {
    const [label, url] = splitColumns(line);
    if (!label || !url || !safeUrl(url)) {
      ctx.addIssue({ code: "custom", message: `Write "Label | https://…" (problem: ${line})` });
    }
    return { label: label ?? "", url: url ?? "" };
  }),
);

export const options = (values: readonly string[]): Option[] =>
  values.map((value) => ({ value, label: value.replaceAll("_", " ") }));

export async function cohortOptions(db: Db): Promise<Option[]> {
  const rows = await db
    .select({ id: s.cohorts.id, name: s.cohorts.name, year: s.cohorts.year })
    .from(s.cohorts)
    .orderBy(s.cohorts.year, s.cohorts.name);
  return rows.map((row) => ({ value: row.id, label: `${row.name} (${row.year})` }));
}

export const publishedLabel = (published: boolean) => (published ? "published" : "draft");
