/** Form fields, and the trip from a submitted form to typed values. */
export type Option = { value: string; label: string };

export type Field = {
  name: string;
  label: string;
  help?: string;
  required?: boolean;
} & (
  | { type: "text" | "textarea" | "markdown" | "url" | "image" | "date" }
  /** Entered and shown in UTC, so it means the same to every admin. */
  | { type: "datetime" }
  /** A clock time whose timezone is chosen in another field. Kept as typed. */
  | { type: "localtime" }
  | { type: "number" }
  | { type: "checkbox" }
  /** One item per line. */
  | { type: "lines" }
  | { type: "select"; options: Option[] }
  | { type: "multiselect"; options: Option[] }
);

/** What a form holds. Drafts are stored in exactly this shape. */
export type FormValues = Record<string, string | string[] | boolean>;

export function readForm(fields: Field[], data: FormData): FormValues {
  return Object.fromEntries(
    fields.map((field) => {
      if (field.type === "checkbox") return [field.name, data.get(field.name) === "on"];
      if (field.type === "multiselect") return [field.name, data.getAll(field.name).map(String)];
      const value = data.get(field.name);
      return [field.name, typeof value === "string" ? value.replace(/\r\n/g, "\n") : ""];
    }),
  );
}

/** Turns form strings into the types the validation schemas expect. Blank means null. */
export function coerce(fields: Field[], values: FormValues) {
  return Object.fromEntries(
    fields.map((field) => {
      const value = values[field.name];
      if (field.type === "checkbox") return [field.name, value === true];
      if (field.type === "multiselect") return [field.name, Array.isArray(value) ? value : []];
      const text = typeof value === "string" ? value : "";
      if (field.type === "lines") {
        return [
          field.name,
          text
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean),
        ];
      }
      const trimmed = text.trim();
      if (field.type === "number") return [field.name, trimmed === "" ? null : Number(trimmed)];
      if (field.type === "datetime") {
        return [field.name, trimmed === "" ? null : new Date(`${trimmed}Z`)];
      }
      return [field.name, trimmed === "" ? null : trimmed];
    }),
  );
}

export const toDateTimeInput = (date: Date | null | undefined) =>
  date ? date.toISOString().slice(0, 16) : "";

/** "a | b | c" lines, used for stats, links and the class steps. */
export const splitColumns = (line: string) => line.split("|").map((part) => part.trim());
export const joinColumns = (...parts: (string | undefined)[]) =>
  parts.filter((part) => part !== undefined && part !== "").join(" | ");
