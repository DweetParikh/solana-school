import { EmptyState } from "@/components/brand/empty-state";
import { Marquee } from "@/components/brand/marquee";
import { NeonCTA } from "@/components/brand/neon-cta";
import { PillButton } from "@/components/brand/pill-button";
import { ReviewWall } from "@/components/brand/review-wall";
import { ClassFlow } from "@/components/site/class-flow";
import { CohortHero } from "@/components/site/cohort-hero";
import { PostList } from "@/components/site/post-list";
import { Section } from "@/components/site/section";
import { StatsGrid } from "@/components/site/stats-grid";
import { TeamCards } from "@/components/site/team-groups";
import { getPosts, getReviews, getSite, getTeam } from "@/lib/data/public";
import { env } from "@/lib/env";

export default async function Home() {
  const { next, current, copy } = await getSite();
  if (!next) {
    return (
      <div className="wrap pt-20">
        <h1 className="sr-only">Solana School</h1>
        <EmptyState title="Nothing here yet">No classes have been added.</EmptyState>
      </div>
    );
  }

  const [posts, reviews, nextTeam] = await Promise.all([
    getPosts(3),
    getReviews({ featuredOnly: true }),
    getTeam(next.id),
  ]);
  // Until the next cohort has its own team, preview the current one.
  const team = nextTeam.length > 0 || !current ? nextTeam : await getTeam(current.id);
  const stats = next.stats.length > 0 ? next.stats : (current?.stats ?? []);
  const hasPast = current && current.id !== next.id;

  return (
    <>
      <div data-season={next.theme.season}>
        <CohortHero cohort={next} />
        <Marquee phrases={next.marqueePhrases} />
      </div>

      <Section title={copy.updatesHeading}>
        {posts.length > 0 ? (
          <>
            <PostList posts={posts} headingLevel="h3" />
            <div className="mt-8">
              <PillButton href="/updates" variant="secondary">
                All updates →
              </PillButton>
            </div>
          </>
        ) : (
          <EmptyState title="No updates yet">
            Announcements about the next class will appear here and on Discord.
          </EmptyState>
        )}
      </Section>

      {stats.length > 0 && (
        <Section title={copy.statsHeading}>
          <StatsGrid stats={stats} note={next.hero.statsNote} />
        </Section>
      )}

      <Section title={copy.flowHeading} intro={copy.flowIntro}>
        <ClassFlow steps={copy.flow} />
      </Section>

      {reviews.length > 0 && (
        <Section title={copy.featuredReviewsHeading}>
          <ReviewWall reviews={reviews.slice(0, 6)} />
          <PillButton href="/reviews" variant="secondary">
            Read all reviews →
          </PillButton>
        </Section>
      )}

      {team.length > 0 && (
        <Section title={copy.teamHeading}>
          <TeamCards members={team.slice(0, 4)} />
          <div className="mt-10">
            <PillButton href="/people" variant="secondary">
              Meet everyone →
            </PillButton>
          </div>
        </Section>
      )}

      <div className="wrap grid gap-6 pt-24 md:grid-cols-3">
        <h2 className="sr-only">Get involved</h2>
        <NeonCTA
          title={copy.ctaApply}
          cta={next.applyOpen ? copy.ctaApplyButton : (next.hero.applyClosedLabel ?? "Closed")}
          href="/apply"
          disabled={!next.applyOpen}
        />
        <NeonCTA
          title={copy.ctaDiscord}
          cta={copy.ctaDiscordButton}
          href={env.NEXT_PUBLIC_DISCORD_INVITE_URL}
          color="purple"
        />
        <NeonCTA
          title={copy.ctaPast}
          cta={copy.ctaPastButton}
          href={hasPast ? `/class/${current.slug}` : "/people"}
          color="cream"
        />
      </div>
    </>
  );
}
