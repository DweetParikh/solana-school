import { DocsSidebar } from "@/components/brand/docs-sidebar";
import { EmptyState } from "@/components/brand/empty-state";
import type { getSyllabus } from "@/lib/data/public";
import { Markdown } from "./markdown";

type Item = Awaited<ReturnType<typeof getSyllabus>>[number];

/** Docs-style week-by-week syllabus (SPEC §11.6). */
export function SyllabusView({ cohortName, items }: { cohortName: string; items: Item[] }) {
  const weeks = [...new Set(items.map((item) => item.week))].sort((a, b) => a - b);

  return (
    <div className="wrap grid gap-10 pt-12 md:grid-cols-[220px_1fr]">
      <aside className="hidden md:block">
        <div className="sticky top-24">
          {weeks.length > 0 && (
            <DocsSidebar
              label="Weeks"
              sections={[
                {
                  title: "Weeks",
                  items: weeks.map((week) => ({ label: `Week ${week}`, href: `#week-${week}` })),
                },
              ]}
            />
          )}
        </div>
      </aside>
      <div className="max-w-3xl">
        <h1 className="text-4xl font-bold">Syllabus</h1>
        <p className="mt-3 text-lg text-muted">{cohortName}, week by week.</p>
        {weeks.length === 0 && (
          <div className="mt-10">
            <EmptyState title="Coming soon">
              The syllabus hasn&apos;t been published yet.
            </EmptyState>
          </div>
        )}
        {weeks.map((week) => (
          <section key={week} id={`week-${week}`} className="mt-10 scroll-mt-24">
            <h2 className="font-mono text-xs tracking-[0.2em] text-green uppercase">Week {week}</h2>
            <ul className="mt-3 space-y-4">
              {items
                .filter((item) => item.week === week)
                .map((item) => (
                  <li
                    key={item.id}
                    className="rounded-2xl border border-border-subtle bg-bg-raised p-5"
                  >
                    <h3 className="text-xl font-semibold">{item.title}</h3>
                    {item.summary && <Markdown className="mt-2">{item.summary}</Markdown>}
                    {item.topics.length > 0 && (
                      <ul className="mt-3 flex flex-wrap gap-2">
                        {item.topics.map((topic) => (
                          <li
                            key={topic}
                            className="rounded-full border border-green-dark px-3 py-0.5 font-mono text-xs text-green"
                          >
                            {topic}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
