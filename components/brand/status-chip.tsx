import { cn } from "@/lib/utils";

const tones = {
  neutral: "border-line text-muted",
  info: "border-purple text-purple-light",
  warn: "border-yellow text-yellow",
  attention: "border-orange text-orange",
  good: "border-green text-green",
  failed: "border-brand-charge text-brand-charge",
};

const statuses = {
  // submissions
  not_submitted: ["Not submitted", "neutral"],
  pending_review: ["Pending review", "warn"],
  changes_requested: ["Changes requested", "attention"],
  approved: ["Approved", "good"],
  closed: ["Closed", "neutral"],
  // applications
  draft: ["Draft", "neutral"],
  submitted: ["Submitted", "info"],
  under_review: ["Under review", "warn"],
  accepted: ["Accepted", "good"],
  waitlisted: ["Waitlisted", "info"],
  rejected: ["Not accepted", "attention"],
  // certificates
  queued: ["Queued", "neutral"],
  uploading: ["Uploading", "info"],
  minting: ["Minting", "warn"],
  minted: ["Minted", "good"],
  failed: ["Failed", "failed"],
  // attendance
  present: ["Present", "good"],
  absent: ["Absent", "attention"],
  excused: ["Excused", "info"],
} as const satisfies Record<string, readonly [string, keyof typeof tones]>;

export type Status = keyof typeof statuses;
export const ALL_STATUSES = Object.keys(statuses) as Status[];

export function StatusChip({ status, className }: { status: Status; className?: string }) {
  const [label, tone] = statuses[status];
  return (
    <span
      className={cn(
        "inline-block rounded-full border-[1.5px] px-3 py-0.5 font-mono text-[11.5px] tracking-[0.06em] whitespace-nowrap uppercase",
        tones[tone],
        className,
      )}
    >
      {label}
    </span>
  );
}
