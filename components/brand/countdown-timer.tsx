"use client";

import { useSyncExternalStore } from "react";
import { timeLeft } from "@/lib/countdown";

function subscribe(onTick: () => void) {
  const id = setInterval(onTick, 1000);
  return () => clearInterval(id);
}
const now = () => Math.floor(Date.now() / 1000) * 1000;
const serverNow = () => null;

/** Counts down to an ISO timestamp. Shows placeholders until mounted, nothing once it has passed. */
export function CountdownTimer({ target, label }: { target: string; label: string }) {
  const current = useSyncExternalStore(subscribe, now, serverNow);
  const left = current === null ? undefined : timeLeft(Date.parse(target), current);
  if (left === null) return null;

  const units = [
    [left?.days, "days"],
    [left?.hours, "hrs"],
    [left?.minutes, "min"],
    [left?.seconds, "sec"],
  ] as const;

  return (
    <div>
      <p className="mb-3 font-mono text-xs tracking-[0.2em] text-muted uppercase">{label}</p>
      <div
        role="timer"
        aria-label={label}
        className="grid max-w-[360px] grid-cols-4 gap-2 sm:flex sm:max-w-none sm:gap-3"
      >
        {units.map(([value, unit]) => (
          <div
            key={unit}
            className="rounded-[14px] border-2 border-border-subtle bg-bg-raised px-1 py-2.5 text-center sm:min-w-[78px] sm:px-4"
          >
            <b className="block font-display text-[34px] leading-tight text-yellow tabular-nums">
              {value === undefined ? "--" : String(value).padStart(2, "0")}
            </b>
            <span className="font-mono text-[10.5px] tracking-[0.16em] text-muted uppercase">
              {unit}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
