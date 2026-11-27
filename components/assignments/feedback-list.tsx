import { LocalTime } from "@/components/brand/local-time";
import { Markdown } from "@/components/site/markdown";
import type { getFeedback } from "@/lib/coursework/assignments";

const verbs = {
  approved: "approved this",
  changes_requested: "asked for changes",
  comment: "commented",
};

/** Newest first. Comments are GitHub markdown, so they're rendered (and sanitised). */
export function FeedbackList({ feedback }: { feedback: Awaited<ReturnType<typeof getFeedback>> }) {
  return (
    <ul className="space-y-3">
      {feedback.map((entry) => (
        <li key={entry.id} className="rounded-xl border border-border-subtle bg-bg-raised p-4">
          <p className="text-sm text-muted">
            <b className="text-cream">{entry.author ?? "A reviewer"}</b> {verbs[entry.kind]} ·{" "}
            <LocalTime iso={entry.createdAt.toISOString()} />
          </p>
          {entry.body && <Markdown className="mt-2 break-words">{entry.body}</Markdown>}
        </li>
      ))}
    </ul>
  );
}
