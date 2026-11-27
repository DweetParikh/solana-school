import type { Metadata } from "next";
import { EmptyState } from "@/components/brand/empty-state";
import { PageHero } from "@/components/site/page-hero";
import { PostList } from "@/components/site/post-list";
import { getPosts } from "@/lib/data/public";

export const metadata: Metadata = { title: "Updates" };

export default async function Page() {
  const posts = await getPosts();
  return (
    <>
      <PageHero
        tag="Solana School · Updates"
        headline={"Latest\nupdates"}
        highlight="updates"
        subtext="Announcements about the next class."
      />
      <div className="wrap">
        {posts.length > 0 ? (
          <PostList posts={posts} />
        ) : (
          <EmptyState title="No updates yet">
            Announcements will appear here and on Discord.
          </EmptyState>
        )}
      </div>
    </>
  );
}
