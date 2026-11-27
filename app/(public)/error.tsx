"use client";

import { EmptyState } from "@/components/brand/empty-state";
import { pillStyles } from "@/components/brand/pill-button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="wrap pt-20">
      <h1 className="sr-only">Something went wrong</h1>
      <EmptyState
        title="Something went wrong"
        action={
          <button type="button" onClick={reset} className={pillStyles()}>
            Try again
          </button>
        }
      >
        We couldn&apos;t load this page.
      </EmptyState>
    </div>
  );
}
