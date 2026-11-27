import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Code, Layers } from "lucide-react";
import { AlumniCard } from "@/components/brand/alumni-card";
import { BrushHeading } from "@/components/brand/brush-heading";
import { CountdownTimer } from "@/components/brand/countdown-timer";
import { DisplayHeadline } from "@/components/brand/display-headline";
import { DocsSidebar } from "@/components/brand/docs-sidebar";
import { EmptyState } from "@/components/brand/empty-state";
import { Marquee } from "@/components/brand/marquee";
import { NeonCTA } from "@/components/brand/neon-cta";
import { PillButton } from "@/components/brand/pill-button";
import { ProgressSteps } from "@/components/brand/progress-steps";
import { ProjectCard } from "@/components/brand/project-card";
import { ReviewWall } from "@/components/brand/review-wall";
import { SeasonStickers } from "@/components/brand/season-stickers";
import { SessionCard } from "@/components/brand/session-card";
import { SiteFooter } from "@/components/brand/site-footer";
import { SiteHeader } from "@/components/brand/site-header";
import { StatCard } from "@/components/brand/stat-card";
import { ALL_STATUSES, StatusChip } from "@/components/brand/status-chip";
import { TagLabel } from "@/components/brand/tag-label";
import { TaskCard } from "@/components/brand/task-card";
import { TeamCard } from "@/components/brand/team-card";
import { WaitlistForm } from "@/components/brand/waitlist-form";
import { demoWaitlist } from "./actions";

export const metadata: Metadata = { title: "Styleguide", robots: { index: false } };

const swatches = [
  ["bg", "bg-bg"],
  ["bg-raised", "bg-bg-raised"],
  ["line", "bg-line"],
  ["cream", "bg-cream"],
  ["muted", "bg-muted"],
  ["green", "bg-green"],
  ["green-dark", "bg-green-dark"],
  ["yellow", "bg-yellow"],
  ["orange", "bg-orange"],
  ["purple", "bg-purple"],
  ["ice", "bg-ice"],
  ["solana gradient", "bg-linear-to-r from-[#9945FF] to-[#14F195]"],
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="wrap pt-16">
      <h2 className="mb-8 border-b border-line pb-2 font-mono text-xs tracking-[0.2em] text-muted uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

const navItems = [
  { label: "Winter Class", href: "/class/winter-2027" },
  { label: "Fall Class", href: "/class/fall-2026", also: ["/_styleguide"] },
  { label: "Reviews", href: "/reviews" },
  { label: "People", href: "/people" },
];

const socialLinks = (["x", "linkedin", "discord", "instagram"] as const).map((platform) => ({
  platform,
  url: "https://example.com",
}));

export default function Styleguide() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <>
      <SiteHeader items={navItems} discordUrl="https://example.com" />
      <main className="flex-1">
        <Section title="Colour tokens">
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {swatches.map(([name, className]) => (
              <li key={name}>
                <div className={`h-16 rounded-lg border border-line ${className}`} />
                <p className="mt-1 font-mono text-xs text-muted">{name}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Type · TagLabel · DisplayHeadline · BrushHeading">
          <TagLabel>Solana School · Fall Class · Showcase</TagLabel>
          <DisplayHeadline
            as="p"
            size="page"
            text={"Fall 2026\nDemo Day winners"}
            highlight="winners"
            className="my-6"
          />
          <p className="max-w-xl text-xl text-muted">Body copy in Archivo, 16–20px, muted.</p>
          <p className="mt-3 mb-8 font-mono text-xs tracking-[0.2em] text-green uppercase">
            Mono label · IBM Plex Mono
          </p>
          <BrushHeading as="h3">The class in numbers</BrushHeading>
        </Section>

        <Section title="PillButton">
          <div className="flex flex-wrap gap-4">
            <PillButton>Apply</PillButton>
            <PillButton variant="secondary">Get updates on Discord</PillButton>
            <PillButton variant="cream">Explore Fall Class →</PillButton>
            <PillButton disabled>Applications opening soon</PillButton>
            <PillButton variant="black" size="sm">
              ↘ Apply now
            </PillButton>
          </div>
        </Section>

        <Section title="Marquee">
          <Marquee
            phrases={[
              "Debug together",
              "Ship for Demo Day",
              "From first PDA",
              "To Colosseum",
              "Come curious",
              "Leave shipping",
            ]}
          />
        </Section>

        <Section title="StatCard">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["7", "Weeks of hands-on building"],
              ["21", "Live sessions, Mon/Wed/Fri"],
              ["1.5h", "Per session, built live in class"],
              ["1", "Demo Day to ship for"],
            ].map(([value, label], i) => (
              <StatCard key={label} value={value!} label={label!} index={i} />
            ))}
          </div>
        </Section>

        <Section title="SeasonStickers · winter / fall">
          <div className="grid gap-8 lg:grid-cols-2">
            <SeasonStickers season="winter" label={"Solana School\nWinter Class"} />
            <SeasonStickers season="fall" label={"Solana School\nFall Class"} />
          </div>
          <div className="mt-8 flex gap-10">
            <SeasonStickers season="fall" variant="corner" />
            <SeasonStickers season="winter" variant="corner" />
          </div>
        </Section>

        <Section title="CountdownTimer · WaitlistForm">
          <div className="flex flex-col gap-10">
            <CountdownTimer target="2099-01-01T00:00:00Z" label="Applications open in" />
            <WaitlistForm action={demoWaitlist} />
          </div>
        </Section>

        <Section title="TeamCard">
          <div className="space-y-6">
            <TeamCard
              name="Andre Correia"
              roleLine="Main host · Head of DevRel"
              bio="Head of Developer Relations at Solana Foundation."
              highlight
            />
            <TeamCard
              index={1}
              ring="green"
              name="Chaerin Kim"
              roleLine="Main host · Developer Relations"
              bio="With you at every session, from your first PDA to Demo Day."
            />
          </div>
        </Section>

        <Section title="ReviewWall · ReviewCard">
          <ReviewWall
            reviews={[
              "Replace this with a real review from a cohort member. Keep it honest and specific.",
              "What did you build? What clicked? What would you tell the next cohort?",
              "Short reviews work great too.",
              "Reviews can also come from guest lecturers, TAs or alumni of earlier cohorts.",
              "Paste the exact words people sent you so the wall stays authentic.",
              "Add as many as you like. The wall lays itself out.",
            ].map((body) => ({
              id: body,
              body,
              authorName: "Builder name",
              authorSubtitle: "Fall 2026",
            }))}
          />
        </Section>

        <Section title="ProjectCard · AlumniCard">
          <div className="grid gap-6 md:grid-cols-3">
            {(["winner_1", "winner_2", "none"] as const).map((placement, i) => (
              <ProjectCard
                key={placement}
                index={i}
                project={{
                  title: "Sample project",
                  tagline: "What it does in one sentence.",
                  builders: ["Builder name"],
                  placement,
                  colosseum: i === 0,
                  links: [{ label: "GitHub", url: "https://example.com" }],
                }}
              />
            ))}
          </div>
          <div className="mt-8 max-w-sm">
            <AlumniCard
              alumnus={{
                handle: "sample",
                name: "Builder name",
                headline: "Building on Solana",
                cohorts: ["Fall 2026"],
                isWinner: true,
              }}
            />
          </div>
        </Section>

        <Section title="NeonCTA">
          <div className="grid gap-6 md:grid-cols-3">
            <NeonCTA title="Apply for the next class" cta="Apply now" href="/apply" />
            <NeonCTA title="Hang out with us" cta="Join Discord" href="/" color="purple" />
            <NeonCTA
              title="See what fall built"
              cta="Explore past classes"
              href="/"
              color="cream"
            />
          </div>
        </Section>

        <Section title="SessionCard · StatusChip">
          <div className="space-y-4">
            {(["open", "not_yet", "students_only"] as const).map((joinState) => (
              <SessionCard
                key={joinState}
                title="Anchor: build a vault & escrow from scratch"
                week={2}
                startsAt="2026-09-09T16:00:00Z"
                durationMin={90}
                isNext={joinState === "open"}
                joinState={joinState}
              />
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            {ALL_STATUSES.map((status) => (
              <StatusChip key={status} status={status} />
            ))}
          </div>
        </Section>

        <Section title="Docs style · DocsSidebar · ProgressSteps · TaskCard · EmptyState">
          <div className="grid gap-8 md:grid-cols-[240px_1fr]">
            <DocsSidebar
              label="Example"
              activeHref="/dashboard"
              sections={[
                {
                  items: [
                    { label: "Start here", href: "/dashboard" },
                    { label: "Assignments", href: "/dashboard/assignments" },
                  ],
                },
              ]}
            >
              <ProgressSteps
                title="Certificate"
                steps={[
                  { label: "Assignments approved", done: true },
                  { label: "Attendance 75%" },
                  { label: "Attend Demo Day" },
                  { label: "Link a wallet" },
                ]}
              />
            </DocsSidebar>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <TaskCard
                  icon={Layers}
                  title="Build a vault"
                  description="Deposit and withdraw from a PDA-owned vault."
                  meta="Est. ~45 min"
                  href="/dashboard/assignments"
                  linkLabel="Open assignment"
                  chip={<StatusChip status="pending_review" />}
                />
                <TaskCard
                  icon={Code}
                  title="Escrow program"
                  description="Trustless token swap with Anchor."
                  meta="Due Fri"
                  href="/dashboard/assignments"
                  linkLabel="Open assignment"
                />
              </div>
              <EmptyState title="Nothing due">New assignments will appear here.</EmptyState>
            </div>
          </div>
        </Section>
      </main>
      <SiteFooter socialLinks={socialLinks} discordUrl="https://example.com" />
    </>
  );
}
