import Link from "next/link";
import { cn } from "@/lib/utils";

/** Pill links that set `?cohort=`. */
export function CohortFilter({
  basePath,
  options,
  selected,
  label,
}: {
  basePath: string;
  /** `slug: null` links to the unfiltered page. */
  options: { slug: string | null; label: string }[];
  selected: string | null;
  label: string;
}) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = option.slug === selected;
          return (
            <li key={option.slug ?? "all"}>
              <Link
                href={option.slug ? `${basePath}?cohort=${option.slug}` : basePath}
                scroll={false}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "block rounded-full border-2 px-4 py-1.5 font-mono text-xs tracking-[0.1em] uppercase",
                  active
                    ? "border-green bg-green text-ink"
                    : "border-line text-muted hover:text-cream",
                )}
              >
                {option.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
