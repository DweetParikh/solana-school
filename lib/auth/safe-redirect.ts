/** Only paths on this site are accepted as a post-sign-in destination. */
export function safeCallbackPath(value: unknown, fallback = "/dashboard") {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  // Resolving catches "//host", "/\host" and tab/newline tricks that browsers normalise.
  const base = "https://site.invalid";
  const url = new URL(value, base);
  return url.origin === base ? url.pathname + url.search : fallback;
}
