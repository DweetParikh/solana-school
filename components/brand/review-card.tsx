import {
  AVATAR_RINGS,
  borderAccent,
  cycle,
  REVIEW_BORDERS,
  TILTS,
  type Accent,
} from "@/lib/palette";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";

export type Review = {
  id: string;
  body: string;
  authorName: string;
  authorSubtitle: string;
  avatarUrl?: string | null;
  borderColor?: Accent | null;
};

export function ReviewCard({
  review,
  index = 0,
  className,
}: {
  review: Review;
  index?: number;
  className?: string;
}) {
  return (
    <figure
      className={cn(
        "rounded-[20px] border-2 bg-bg-raised p-7 shadow-card",
        borderAccent[review.borderColor ?? cycle(REVIEW_BORDERS, index)],
        cycle(TILTS, index),
        className,
      )}
    >
      <span aria-hidden="true" className="block h-9 font-display text-7xl leading-none text-green">
        “
      </span>
      <blockquote className="mt-3 text-lg leading-normal whitespace-pre-line">
        {review.body}
      </blockquote>
      <figcaption className="mt-5 flex items-center gap-3">
        <Avatar name={review.authorName} src={review.avatarUrl} ring={cycle(AVATAR_RINGS, index)} />
        <span>
          <b className="block">{review.authorName}</b>
          <span className="font-mono text-xs text-muted">{review.authorSubtitle}</span>
        </span>
      </figcaption>
    </figure>
  );
}
