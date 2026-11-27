/** Splits a headline line around the last occurrence of the highlight word(s). */
export function splitHighlight(line: string, highlight?: string) {
  const at = highlight ? line.toLowerCase().lastIndexOf(highlight.toLowerCase()) : -1;
  if (!highlight || at < 0) return { before: line, match: "", after: "" };
  const end = at + highlight.length;
  return { before: line.slice(0, at), match: line.slice(at, end), after: line.slice(end) };
}
