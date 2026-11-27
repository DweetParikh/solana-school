import { BrushHeading } from "@/components/brand/brush-heading";
import { cn } from "@/lib/utils";

/** A page section introduced by a brush heading. */
export function Section({
  title,
  intro,
  id,
  className,
  children,
}: {
  title: string;
  intro?: string;
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={cn("wrap pt-20", className)}>
      <BrushHeading>{title}</BrushHeading>
      {intro && <p className="mt-7 max-w-2xl text-lg text-muted sm:text-xl">{intro}</p>}
      <div className="mt-11">{children}</div>
    </section>
  );
}
