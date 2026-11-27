"use client";

import { useActionState } from "react";
import { pillStyles } from "@/components/brand/pill-button";
import { submitStaffCode } from "./actions";

export function CodeForm({ label }: { label: string }) {
  const [state, action, pending] = useActionState(submitStaffCode, {});
  return (
    <form action={action} className="mt-6">
      <label htmlFor="code" className="block font-bold">
        6-digit code
      </label>
      <input
        id="code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        required
        className="mt-2 w-full rounded-xl border-2 border-line bg-bg-raised px-4 py-3 font-mono text-2xl tracking-[0.3em] focus:border-green"
      />
      <p role="alert" className="mt-2 min-h-6 text-sm text-orange">
        {state.error}
      </p>
      <button
        type="submit"
        disabled={pending}
        className={pillStyles({ disabled: pending, className: "w-full" })}
      >
        {pending ? "Checking…" : label}
      </button>
    </form>
  );
}
