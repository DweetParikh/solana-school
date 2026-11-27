/** What happened after pressing Join or Check in. Only known messages are shown. */
const notices: Record<string, { text: string; ok?: boolean }> = {
  checked_in: { text: "You're checked in.", ok: true },
  already: { text: "Your attendance for this session is already recorded.", ok: true },
  calendar_reset: { text: "New calendar link made. The old one no longer works.", ok: true },
  students_only: { text: "That's only for students of this class." },
  not_yet: { text: "This session isn't open yet. It opens 10 minutes before the start." },
  ended: { text: "That session has ended." },
  no_link: { text: "The Meet link hasn't been added yet. Check Discord or try again shortly." },
  slow_down: { text: "Too many attempts. Wait a few minutes and try again." },
};

export function ScheduleNotice({ code }: { code: string | string[] | undefined }) {
  if (typeof code !== "string" || !Object.hasOwn(notices, code)) return null;
  const { text, ok } = notices[code]!;
  return (
    <p
      role={ok ? "status" : "alert"}
      className={`mb-6 rounded-xl border p-3 ${ok ? "border-green text-green" : "border-orange text-orange"}`}
    >
      {text}
    </p>
  );
}
