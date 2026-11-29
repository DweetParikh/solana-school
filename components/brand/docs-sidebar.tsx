import Link from "next/link";
import { cn } from "@/lib/utils";

export type DocsSection = { title?: string; items: { label: string; href: string }[] };

export function DocsSidebar({
  sections,
  activeHref,
  label,
  children,
}: {
  sections: DocsSection[];
  activeHref?: string;
  label: string;
  /** e.g. a ProgressSteps panel */
  children?: React.ReactNode;
}) {
  return (
    <nav aria-label={label} className="flex flex-col gap-6">
      {sections.map((section, i) => (
        <div key={section.title ?? i}>
          {section.title && (
            <p className="mb-2 px-4 font-mono text-[11px] tracking-[0.18em] text-muted uppercase">
              {section.title}
            </p>
          )}
          <ul>
            {section.items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={item.href === activeHref ? "page" : undefined}
                  className={cn(
                    "block rounded-lg px-4 py-2 text-[15px]",
                    item.href === activeHref
                      ? "bg-purple-dark text-purple-light"
                      : "text-muted hover:bg-bg-raised hover:text-cream",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {children}
    </nav>
  );
}
