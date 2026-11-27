"use client";

import { useSyncExternalStore } from "react";
import { formatDateTime } from "@/lib/format";

const subscribe = () => () => {};

/** A timestamp in the viewer's timezone, with the zone label. The server render uses UTC. */
export function LocalTime({ iso }: { iso: string }) {
  const timeZone = useSyncExternalStore(
    subscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "UTC",
  );
  return <time dateTime={iso}>{formatDateTime(iso, timeZone)}</time>;
}
