import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

/** SPEC §4.3 and §10. The staff area is not in any sitemap or link. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/settings", env.STAFF_PATH] },
  };
}
