"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Reloads the page's data when a session's window opens or closes, so the buttons change
 * without a manual refresh. The server still checks the time on every press.
 */
export function RefreshAt({ times }: { times: string[] }) {
  const router = useRouter();
  const key = times.join(",");

  useEffect(() => {
    const now = Date.now();
    const next = Math.min(
      ...key
        .split(",")
        .map((time) => Date.parse(time))
        .filter((time) => time > now),
    );
    // Timers can't wait longer than about 24 days; nothing here needs to.
    if (!Number.isFinite(next) || next - now > 86_400_000) return;
    const timer = setTimeout(() => router.refresh(), next - now + 1000);
    return () => clearTimeout(timer);
  }, [key, router]);

  return null;
}
