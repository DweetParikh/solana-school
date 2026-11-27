import { cn } from "@/lib/utils";

export type Step = { label: string; done?: boolean; detail?: string };

/** Numbered quickstart-style checklist. */
export function ProgressSteps({
  title,
  meta,
  steps,
}: {
  title: string;
  meta?: string;
  steps: Step[];
}) {
  return (
    <div className="rounded-xl border border-border-subtle bg-bg-raised p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">{title}</p>
        <p className="font-mono text-xs text-muted">
          {meta ?? `${steps.filter((s) => s.done).length}/${steps.length}`}
        </p>
      </div>
      <ol className="mt-3 space-y-3">
        {steps.map((step, i) => (
          <li key={step.label} className="flex items-start gap-3 text-[15px]">
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border font-mono text-[11px]",
                step.done ? "border-green bg-green text-ink" : "border-line text-muted",
              )}
            >
              {step.done ? "✓" : i + 1}
            </span>
            <span className={step.done ? "text-cream" : "text-muted"}>
              {step.label}
              <span className="sr-only">{step.done ? " (done)" : " (to do)"}</span>
              {step.detail && <span className="block text-xs text-dim">{step.detail}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
