"use client";

import { useActionState, useId } from "react";
import { pillStyles } from "./pill-button";

export type WaitlistState = { status: "idle" | "success" | "error"; message?: string };
export type WaitlistAction = (state: WaitlistState, data: FormData) => Promise<WaitlistState>;

export function WaitlistForm({ action, cohortId }: { action: WaitlistAction; cohortId?: string }) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const id = useId();

  return (
    <form action={formAction} className="max-w-xl">
      {cohortId && <input type="hidden" name="cohortId" value={cohortId} />}
      <label
        htmlFor={id}
        className="mb-3 block font-mono text-xs tracking-[0.2em] text-muted uppercase"
      >
        Get an email when applications open
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id={id}
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          placeholder="you@example.com"
          className="min-w-0 flex-1 rounded-full border-2 border-line bg-bg-raised px-5 py-3 placeholder:text-dim focus:border-green"
        />
        <button type="submit" disabled={pending} className={pillStyles({ disabled: pending })}>
          {pending ? "Joining…" : "Join the waitlist"}
        </button>
      </div>
      <p
        role="status"
        className={`mt-3 min-h-6 text-sm ${state.status === "error" ? "text-orange" : "text-green"}`}
      >
        {state.message}
      </p>
    </form>
  );
}
