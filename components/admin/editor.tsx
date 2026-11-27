"use client";

import { useActionState } from "react";
import type { EditorState } from "@/app/staff/(admin)/actions";
import type { Field, FormValues } from "@/lib/admin/fields";
import { ImageInput } from "./image-input";
import { buttonClass, inputClass, primaryButtonClass } from "./ui";

function Control({
  field,
  value,
  uploads,
  describedBy,
  invalid,
}: {
  field: Field;
  value: FormValues[string] | undefined;
  uploads: boolean;
  describedBy?: string;
  invalid: boolean;
}) {
  const common = {
    id: field.name,
    name: field.name,
    "aria-describedby": describedBy,
    "aria-invalid": invalid || undefined,
    className: inputClass,
  };
  const textValue = typeof value === "string" ? value : "";

  switch (field.type) {
    case "textarea":
    case "lines":
    case "markdown":
      return (
        <textarea
          {...common}
          defaultValue={textValue}
          rows={field.type === "markdown" ? 12 : field.type === "lines" ? 6 : 3}
          className={`${inputClass} ${field.type === "textarea" ? "" : "font-mono text-sm"}`}
        />
      );
    case "select":
      return (
        <select {...common} defaultValue={textValue}>
          <option value="">{field.required ? "Choose…" : "None"}</option>
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    case "multiselect":
      return (
        <select
          {...common}
          multiple
          defaultValue={Array.isArray(value) ? value : []}
          size={Math.min(6, Math.max(2, field.options.length))}
        >
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    case "image":
      return <ImageInput {...common} initial={textValue} uploads={uploads} />;
    default:
      return (
        <input
          {...common}
          type={
            {
              number: "number",
              date: "date",
              datetime: "datetime-local",
              localtime: "datetime-local",
              url: "url",
            }[field.type as string] ?? "text"
          }
          defaultValue={textValue}
        />
      );
  }
}

export function Editor({
  fields,
  values,
  action,
  uploads,
  drafts,
  isNew,
  preview = true,
}: {
  fields: Field[];
  values: FormValues;
  action: (state: EditorState, data: FormData) => Promise<EditorState>;
  uploads: boolean;
  drafts: boolean;
  isNew: boolean;
  /** False for records with no preview page. */
  preview?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const current = state.values ?? values;

  return (
    // Remounting after a failed save restores what was typed (React resets forms).
    <form key={state.attempt ?? 0} action={formAction} className="space-y-5">
      {state.message && (
        <p role="alert" className="rounded-lg border border-orange p-3 text-orange">
          {state.message}
          {state.errors?.[""] && ` ${state.errors[""]}`}
        </p>
      )}
      {fields.map((field) => {
        const error = state.errors?.[field.name];
        const help = field.help ? `${field.name}-help` : undefined;
        const errorId = error ? `${field.name}-error` : undefined;
        const describedBy = [help, errorId].filter(Boolean).join(" ") || undefined;
        if (field.type === "checkbox") {
          return (
            <label key={field.name} className="flex items-center gap-3 font-bold">
              <input
                type="checkbox"
                name={field.name}
                defaultChecked={current[field.name] === true}
                className="size-4 accent-(--color-green)"
              />
              {field.label}
            </label>
          );
        }
        return (
          <div key={field.name}>
            <label htmlFor={field.name} className="mb-1.5 block text-sm font-bold">
              {field.label}
              {field.required && <span aria-hidden="true"> *</span>}
            </label>
            <Control
              field={field}
              value={current[field.name]}
              uploads={uploads}
              describedBy={describedBy}
              invalid={Boolean(error)}
            />
            {field.help && (
              <p id={help} className="mt-1 text-xs text-muted">
                {field.help}
              </p>
            )}
            {error && (
              <p id={errorId} className="mt-1 text-sm text-orange">
                {error}
              </p>
            )}
          </div>
        );
      })}

      <div className="sticky bottom-0 flex flex-wrap gap-3 border-t border-border-subtle bg-bg py-3">
        {drafts && !isNew ? (
          <>
            <button
              type="submit"
              name="intent"
              value="publish"
              disabled={pending}
              className={primaryButtonClass}
            >
              Publish
            </button>
            <button
              type="submit"
              name="intent"
              value="preview"
              disabled={pending}
              className={buttonClass}
            >
              Save draft &amp; preview
            </button>
            <button
              type="submit"
              name="intent"
              value="draft"
              disabled={pending}
              className={buttonClass}
            >
              Save draft
            </button>
          </>
        ) : (
          <>
            <button
              type="submit"
              name="intent"
              value="save"
              disabled={pending}
              className={primaryButtonClass}
            >
              {isNew ? "Create" : "Save"}
            </button>
            {preview && (
              <button
                type="submit"
                name="intent"
                value="preview"
                disabled={pending}
                className={buttonClass}
              >
                {isNew ? "Create & preview" : "Save & preview"}
              </button>
            )}
          </>
        )}
        {pending && (
          <span role="status" className="self-center text-sm text-muted">
            Saving…
          </span>
        )}
      </div>
    </form>
  );
}
