import Link from "next/link";
import { cn } from "@/lib/utils";

/** Links to switch class, shown only when there's more than one to choose from. */
export function ClassPicker({
  basePath,
  classes,
  selected,
}: {
  basePath: string;
  classes: { slug: string; name: string }[];
  selected: string;
}) {
  if (classes.length < 2) return null;
  return (
    <nav aria-label="Class" className="mt-5 flex flex-wrap gap-2">
      {classes.map((item) => (
        <Link
          key={item.slug}
          href={`${basePath}?class=${item.slug}`}
          aria-current={item.slug === selected ? "page" : undefined}
          className={cn(
            "rounded-full border-2 px-4 py-1.5 text-sm font-bold",
            item.slug === selected ? "border-green bg-green text-ink" : "border-line",
          )}
        >
          {item.name}
        </Link>
      ))}
    </nav>
  );
}
