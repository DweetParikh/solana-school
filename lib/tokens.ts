/** Reads the colour tokens out of `app/globals.css`, so they're written down only once. */
export function parseTokens(css: string) {
  const root = /:root\s*\{([\s\S]*?)\n\}/.exec(css.replace(/\/\*[\s\S]*?\*\//g, ""))?.[1] ?? "";
  return new Map(
    [...root.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map(
      (match) => [match[1]!, match[2]!.replace(/\s+/g, " ").trim()] as const,
    ),
  );
}

const channels = (hex: string) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);

const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map((v) =>
    v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

/** The WCAG contrast ratio of two "#rrggbb" colours. AA needs 4.5 for small text. */
export function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high! + 0.05) / (low! + 0.05);
}

/** What CSS `color-mix(in srgb, a share%, b)` produces. */
export function mix(a: string, share: number, b: string) {
  const other = channels(b);
  return `#${channels(a)
    .map((v, i) =>
      Math.round((v * share + other[i]! * (1 - share)) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
