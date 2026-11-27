/** Vercel sets x-forwarded-for itself. Behind another proxy, make sure it can't be spoofed. */
export const clientIp = (headers: Headers) =>
  headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
