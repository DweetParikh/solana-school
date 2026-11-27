import { resetCalendarAction } from "@/app/(public)/schedule/actions";

const button =
  "cursor-pointer rounded-full border-2 border-line px-4 py-2 text-sm font-bold hover:border-green";

export function CalendarLinks({
  siteUrl,
  cohortSlug,
  privateToken,
}: {
  siteUrl: string;
  cohortSlug: string;
  /** Only for someone with a place in a class. */
  privateToken: string | null;
}) {
  return (
    <section className="mt-10 rounded-2xl border border-border-subtle bg-bg-raised p-5">
      <h2 className="text-lg font-bold">Add to your calendar</h2>
      <p className="mt-1 text-sm text-muted">
        Download this class&apos;s dates. This file has no Meet links.
      </p>
      {/* A plain link: this is a file, not a page. */}
      <a href={`/schedule.ics?cohort=${cohortSlug}`} className={`${button} mt-3 inline-block`}>
        Download .ics
      </a>

      {privateToken && (
        <div className="mt-6 border-t border-border-subtle pt-4">
          <label htmlFor="calendar-url" className="font-bold">
            Your private calendar link (with Meet links)
          </label>
          <p className="mt-1 text-sm text-muted">
            In your calendar app, choose “subscribe from URL” and paste it. Anyone with this link
            can see your Meet links, so don&apos;t share it.
          </p>
          <input
            id="calendar-url"
            readOnly
            value={`${siteUrl}/schedule.ics?token=${privateToken}`}
            className="mt-2 w-full rounded-lg border border-line bg-bg px-3 py-2 font-mono text-xs"
          />
          <form action={resetCalendarAction} className="mt-3">
            <button type="submit" className={button}>
              Reset link
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
