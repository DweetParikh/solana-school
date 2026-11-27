import Link from "next/link";
import type { LucideIcon } from "lucide-react";

export function TaskCard({
  icon: Icon,
  title,
  description,
  meta,
  href,
  linkLabel,
  chip,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  /** e.g. "Est. ~45 min" or "Due Fri" */
  meta?: string;
  href: string;
  linkLabel: string;
  chip?: React.ReactNode;
}) {
  return (
    <article className="flex h-full flex-col rounded-2xl border border-border-subtle bg-bg-raised p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-9 place-items-center rounded-lg bg-bg text-green">
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
        {chip}
      </div>
      <h3 className="mt-4 text-lg leading-snug font-semibold">{title}</h3>
      <p className="mt-2 line-clamp-2 text-[15px] text-muted">{description}</p>
      <div className="mt-auto pt-4">
        {meta && <p className="font-mono text-xs text-muted">{meta}</p>}
        <Link href={href} className="mt-1 inline-block text-[15px] font-semibold hover:text-green">
          {linkLabel} <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}
