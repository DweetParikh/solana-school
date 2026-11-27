/** Only http(s) links from the database are ever put in an href. */
export function safeUrl(url: string | null | undefined) {
  if (!url) return null;
  try {
    return ["http:", "https:"].includes(new URL(url).protocol) ? url : null;
  } catch {
    return null;
  }
}

/**
 * `next/image` throws on hosts that aren't in `next.config.ts`, so anything else is
 * dropped (cards then fall back to initials). Allows site files and public Supabase Storage.
 */
export function safeImage(src: string | null | undefined) {
  if (!src) return null;
  if (src.startsWith("/") && !src.startsWith("//")) return src;
  try {
    const url = new URL(src);
    const isPublicStorage =
      url.protocol === "https:" &&
      url.hostname.endsWith(".supabase.co") &&
      url.pathname.startsWith("/storage/v1/object/public/");
    return isPublicStorage ? src : null;
  } catch {
    return null;
  }
}
