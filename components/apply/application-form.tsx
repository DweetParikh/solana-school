"use client";

import { useActionState, useEffect, useRef } from "react";
import type { ApplyState } from "@/app/(public)/apply/actions";
import { pillStyles } from "@/components/brand/pill-button";
import {
  applicationFields,
  experienceLevels,
  type ApplicationField,
  type ApplicationValues,
} from "@/lib/admissions/fields";

const inputClass =
  "w-full rounded-xl border-2 border-line bg-bg-raised px-4 py-2.5 text-cream focus:border-green";

function Control({
  field,
  value,
  describedBy,
  invalid,
}: {
  field: ApplicationField;
  value: ApplicationValues[string] | undefined;
  describedBy?: string;
  invalid: boolean;
}) {
  const common = {
    id: field.name,
    name: field.name,
    "aria-describedby": describedBy,
    "aria-invalid": invalid || undefined,
    "aria-required": !field.optional || undefined,
    className: inputClass,
  };
  const text = typeof value === "string" ? value : "";

  if (field.type === "textarea") {
    return <textarea {...common} rows={4} maxLength={field.maxLength} defaultValue={text} />;
  }
  if (field.type === "select") {
    return (
      <select {...common} defaultValue={text}>
        <option value="">Choose…</option>
        {Object.entries(experienceLevels).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    );
  }
  return <input {...common} type={field.type} maxLength={field.maxLength} defaultValue={text} />;
}

export function ApplicationForm({
  action,
  values,
  githubUsername,
  submitted,
}: {
  action: (state: ApplyState, data: FormData) => Promise<ApplyState>;
  values: ApplicationValues;
  githubUsername: string;
  /** Already sent in: there's no going back to a draft. */
  submitted: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const current = state.values ?? values;
  const form = useRef<HTMLFormElement>(null);

  // Suggest the visitor's timezone, which only the browser knows.
  useEffect(() => {
    const input = form.current?.elements.namedItem("timezone");
    if (input instanceof HTMLInputElement && !input.value) {
      input.value = Intl.DateTimeFormat().resolvedOptions().timeZone;
    }
  }, [state.attempt]);

  return (
    // Remounting restores what was typed (React resets a form after its action).
    // The server does the validation, so a draft can be saved half-finished.
    <form
      key={state.attempt ?? 0}
      ref={form}
      action={formAction}
      noValidate
      className="mt-8 space-y-6"
    >
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`rounded-xl border p-3 ${state.ok ? "border-green text-green" : "border-orange text-orange"}`}
        >
          {state.message}
        </p>
      )}
      <p className="rounded-xl border border-border-subtle bg-bg-raised p-4 text-muted">
        GitHub: <b className="text-cream">{githubUsername}</b> (from your linked account)
      </p>
      {applicationFields.map((field) => {
        const error = state.errors?.[field.name];
        const help = field.help ? `${field.name}-help` : undefined;
        const errorId = error ? `${field.name}-error` : undefined;
        const describedBy = [help, errorId].filter(Boolean).join(" ") || undefined;
        const errorText = error && (
          <p id={errorId} className="mt-1 text-sm text-orange">
            {error}
          </p>
        );

        if (field.type === "checkbox") {
          return (
            <div key={field.name}>
              <label className="flex items-start gap-3 font-bold">
                <input
                  type="checkbox"
                  name={field.name}
                  defaultChecked={current[field.name] === true}
                  aria-describedby={describedBy}
                  aria-invalid={error ? true : undefined}
                  className="mt-1 size-4 shrink-0 accent-(--color-green)"
                />
                {field.label}
              </label>
              {errorText}
            </div>
          );
        }
        return (
          <div key={field.name}>
            <label htmlFor={field.name} className="mb-1.5 block font-bold">
              {field.label}
              {field.optional && <span className="font-normal text-muted"> (optional)</span>}
            </label>
            <Control
              field={field}
              value={current[field.name]}
              describedBy={describedBy}
              invalid={Boolean(error)}
            />
            {field.help && (
              <p id={help} className="mt-1 text-sm text-muted">
                {field.help}
              </p>
            )}
            {errorText}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          name="intent"
          value="submit"
          disabled={pending}
          className={pillStyles({ disabled: pending })}
        >
          {submitted ? "Update my application" : "Submit application"}
        </button>
        {!submitted && (
          <button
            type="submit"
            name="intent"
            value="draft"
            disabled={pending}
            className={pillStyles({ variant: "secondary", disabled: pending })}
          >
            Save draft
          </button>
        )}
        {pending && (
          <span role="status" className="text-sm text-muted">
            Saving…
          </span>
        )}
      </div>
    </form>
  );
}
