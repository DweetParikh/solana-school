"use client";

import { useActionState, useState } from "react";
import type { ReviewState } from "@/app/staff/(admin)/submissions/state";
import { buttonClass, inputClass, primaryButtonClass } from "./ui";

export function ReviewForm({
  action,
  canRequestChanges,
  canMerge,
}: {
  action: (state: ReviewState, data: FormData) => Promise<ReviewState>;
  canRequestChanges: boolean;
  canMerge: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  // Held here so a refused review doesn't throw away what was written.
  const [comment, setComment] = useState("");

  return (
    <form action={formAction} className="space-y-3">
      {state.error && (
        <p role="alert" className="rounded-lg border border-orange p-3 text-orange">
          {state.error}
        </p>
      )}
      <div>
        <label htmlFor="comment" className="mb-1.5 block text-sm font-bold">
          Comment
        </label>
        <textarea
          id="comment"
          name="comment"
          rows={6}
          maxLength={5000}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          aria-describedby="comment-help"
          className={inputClass}
        />
        <p id="comment-help" className="mt-1 text-xs text-muted">
          Posted on GitHub, where anyone who can see the repository can read it, and shown to the
          student here. Required when asking for changes.
        </p>
      </div>
      {canMerge && (
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="merge" className="size-4 accent-(--color-green)" />
          Also merge the pull request when approving
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          name="intent"
          value="approve"
          disabled={pending}
          className={primaryButtonClass}
        >
          Approve
        </button>
        {canRequestChanges && (
          <button
            type="submit"
            name="intent"
            value="changes"
            disabled={pending || !comment.trim()}
            className={buttonClass}
          >
            Request changes
          </button>
        )}
        {pending && (
          <span role="status" className="text-sm text-muted">
            Sending to GitHub…
          </span>
        )}
      </div>
    </form>
  );
}
