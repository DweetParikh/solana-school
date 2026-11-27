"use client";

/** The form students and alumni use. Separate from the staff editor on purpose. */
import { useActionState } from "react";
import type { MemberFormState } from "@/app/(student)/dashboard/state";
import type { Field, FormValues } from "@/lib/admin/fields";

const input =
  "w-full rounded-lg border border-line bg-bg-raised px-3 py-2 text-cream focus:border-green";

function Control({
  field,
  value,
  describedBy,
}: {
  field: Field;
  value: FormValues[string] | undefined;
  describedBy?: string;
}) {
  const common = {
    id: field.name,
    name: field.name,
    "aria-describedby": describedBy,
    className: input,
  };
  const text = typeof value === "string" ? value : "";
  if (field.type === "textarea" || field.type === "markdown" || field.type === "lines") {
    return (
      <textarea
        {...common}
        defaultValue={text}
        rows={field.type === "markdown" ? 8 : 4}
        className={field.type === "textarea" ? input : `${input} font-mono text-sm`}
      />
    );
  }
  return <input {...common} type={field.type === "url" ? "url" : "text"} defaultValue={text} />;
}

export function MemberForm({
  fields,
  values,
  action,
  buttons,
}: {
  fields: Field[];
  values: FormValues;
  action: (state: MemberFormState, data: FormData) => Promise<MemberFormState>;
  /** The first is the main one. */
  buttons: { label: string; intent: string }[];
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const current = state.values ?? values;

  return (
    // Remounting after a refusal restores what was typed (React resets forms).
    <form key={state.attempt ?? 0} action={formAction} className="space-y-5">
      {state.message && (
        <p role="alert" className="rounded-lg border border-orange p-3 text-orange">
          {state.message}
        </p>
      )}
      {fields.map((field) => {
        const error = state.errors?.[field.name];
        const help = field.help ? `${field.name}-help` : undefined;
        const errorId = error ? `${field.name}-error` : undefined;
        const describedBy = [help, errorId].filter(Boolean).join(" ") || undefined;
        const messages = (
          <>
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
          </>
        );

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
        if (field.type === "multiselect") {
          const chosen = new Set(
            Array.isArray(current[field.name]) ? (current[field.name] as string[]) : [],
          );
          return (
            <fieldset key={field.name} aria-describedby={describedBy}>
              <legend className="mb-1.5 text-sm font-bold">{field.label}</legend>
              {field.options.length === 0 ? (
                <p className="text-sm text-muted">There are no classmates to add yet.</p>
              ) : (
                <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-line p-3">
                  {field.options.map((option) => (
                    <label key={option.value} className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        name={field.name}
                        value={option.value}
                        defaultChecked={chosen.has(option.value)}
                        className="size-4 accent-(--color-green)"
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
              )}
              {messages}
            </fieldset>
          );
        }
        return (
          <div key={field.name}>
            <label htmlFor={field.name} className="mb-1.5 block text-sm font-bold">
              {field.label}
              {field.required && <span aria-hidden="true"> *</span>}
            </label>
            <Control field={field} value={current[field.name]} describedBy={describedBy} />
            {messages}
          </div>
        );
      })}

      <div className="flex flex-wrap items-center gap-3">
        {buttons.map((button, i) => (
          <button
            key={button.intent}
            type="submit"
            name="intent"
            value={button.intent}
            disabled={pending}
            className={
              i === 0
                ? "cursor-pointer rounded-full bg-green px-5 py-2.5 font-bold text-ink hover:brightness-110 disabled:opacity-60"
                : "cursor-pointer rounded-full border-2 border-line px-5 py-2 font-bold hover:border-green disabled:opacity-60"
            }
          >
            {button.label}
          </button>
        ))}
        {pending && (
          <span role="status" className="text-sm text-muted">
            Saving…
          </span>
        )}
      </div>
    </form>
  );
}
