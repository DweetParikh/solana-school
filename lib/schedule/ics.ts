/** A minimal iCalendar (RFC 5545) writer. */

export type CalendarEvent = {
  id: string;
  title: string;
  startsAt: Date;
  durationMin: number;
  description?: string;
  /** A Meet link: only for the private feed of someone allowed to have it. */
  location?: string;
};

/** Escaping also stops a title from adding calendar lines of its own. */
const escape = (value: string) =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");

const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");

/** Lines are limited to 75 bytes; a longer one continues on a line starting with a space. */
function fold(line: string) {
  const lines: string[] = [];
  let current = "";
  let bytes = 0;
  for (const character of line) {
    const size = Buffer.byteLength(character);
    if (bytes + size > 75) {
      lines.push(current);
      current = " ";
      bytes = 1;
    }
    current += character;
    bytes += size;
  }
  return [...lines, current].join("\r\n");
}

export function buildCalendar(name: string, events: CalendarEvent[], now = new Date()) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Solana School//Schedule//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escape(name)}`,
    ...events.flatMap((event) => [
      "BEGIN:VEVENT",
      // Stable, so a calendar updates the event instead of adding another.
      `UID:${event.id}@solana-school`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(event.startsAt)}`,
      `DTEND:${stamp(new Date(event.startsAt.getTime() + event.durationMin * 60_000))}`,
      `SUMMARY:${escape(event.title)}`,
      ...(event.description ? [`DESCRIPTION:${escape(event.description)}`] : []),
      ...(event.location ? [`LOCATION:${escape(event.location)}`] : []),
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
