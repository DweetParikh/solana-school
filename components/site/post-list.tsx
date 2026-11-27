import Link from "next/link";
import { borderAccent, cycle, REVIEW_BORDERS } from "@/lib/palette";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PostList({
  posts,
  headingLevel: Heading = "h2",
}: {
  posts: { slug: string; title: string; excerpt: string; date: Date }[];
  headingLevel?: "h2" | "h3";
}) {
  return (
    <ul className="space-y-6">
      {posts.map((post, i) => (
        <li key={post.slug}>
          <article
            className={cn(
              "relative grid gap-2 rounded-[20px] border-[3px] bg-bg-raised p-6 shadow-card sm:grid-cols-[150px_1fr] sm:gap-6",
              borderAccent[cycle(REVIEW_BORDERS, i)],
            )}
          >
            <p className="font-mono text-[13px] tracking-[0.1em] text-yellow uppercase">
              <time dateTime={post.date.toISOString()}>{formatDate(post.date)}</time>
            </p>
            <div>
              <Heading className="font-display text-3xl leading-tight uppercase">
                {/* The stretched link makes the whole card clickable. */}
                <Link href={`/updates/${post.slug}`} className="after:absolute after:inset-0">
                  {post.title}
                </Link>
              </Heading>
              <p className="mt-2 text-muted">{post.excerpt}</p>
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}
