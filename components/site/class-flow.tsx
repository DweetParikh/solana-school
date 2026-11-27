import type { SiteCopy } from "@/lib/site-copy";

/** "How class works": five steps, joined by arrows. */
export function ClassFlow({ steps }: { steps: SiteCopy["flow"] }) {
  return (
    <ol className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-1.5">
      {steps.map((step, i) => (
        <li key={step.title} className="contents">
          {i > 0 && (
            <span aria-hidden="true" className="self-center text-2xl lg:mt-9 lg:self-start">
              <span className="block rotate-90 lg:rotate-0">→</span>
            </span>
          )}
          <div className="flex-1 text-center">
            <div className="rounded-2xl border-[3px] border-cream bg-bg-raised px-3 pt-5 pb-4 shadow-card">
              <h3 className="font-display text-[23px] leading-tight uppercase">{step.title}</h3>
              <p className="mt-1.5 font-mono text-xs text-muted">{step.when}</p>
              {step.pill && (
                <p className="mt-2.5 inline-block rounded-full bg-green px-3 py-1 font-mono text-xs font-semibold text-ink">
                  {step.pill}
                </p>
              )}
            </div>
            <p className="mt-3 px-1.5 text-[14.5px] text-muted">{step.description}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
