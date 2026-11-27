import { EmptyState } from "./empty-state";
import { ReviewCard, type Review } from "./review-card";

/** CSS-columns masonry: 1 / 2 / 3 columns by breakpoint. */
export function ReviewWall({ reviews }: { reviews: Review[] }) {
  if (reviews.length === 0) {
    return (
      <EmptyState title="No reviews yet">
        Approved reviews from alumni will show up on this wall.
      </EmptyState>
    );
  }
  return (
    <div className="gap-7 sm:columns-2 lg:columns-3">
      {reviews.map((review, i) => (
        <ReviewCard key={review.id} review={review} index={i} className="mb-8 break-inside-avoid" />
      ))}
    </div>
  );
}
