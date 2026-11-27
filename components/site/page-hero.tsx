import { DisplayHeadline } from "@/components/brand/display-headline";
import { TagLabel } from "@/components/brand/tag-label";

/** Tag, headline and intro used at the top of the smaller pages. */
export function PageHero({
  tag,
  headline,
  highlight,
  subtext,
  aside,
  children,
}: {
  tag: string;
  headline: string;
  highlight?: string;
  subtext?: string;
  aside?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="wrap flex items-start justify-between gap-8 pt-14 pb-12">
      <div className="min-w-0">
        <TagLabel>{tag}</TagLabel>
        <DisplayHeadline size="page" text={headline} highlight={highlight} className="mt-7 mb-6" />
        {subtext && <p className="max-w-xl text-lg text-muted sm:text-[22px]">{subtext}</p>}
        {children && <div className="mt-8">{children}</div>}
      </div>
      {aside && <div className="mr-[4%] hidden shrink-0 md:block">{aside}</div>}
    </div>
  );
}
