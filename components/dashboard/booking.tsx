"use client";

import Cal from "@calcom/embed-react";
import { useState } from "react";

/** Cal.com's booking calendar. Nothing from Cal.com loads until someone asks for it. */
export function Booking({ calLink, name }: { calLink: string; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="cursor-pointer rounded-full border-2 border-line px-4 py-2 text-sm font-bold hover:border-green"
        >
          {open ? "Hide calendar" : "Book a time"}
          <span className="sr-only"> with {name}</span>
        </button>
        <a
          href={`https://cal.com/${calLink}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm underline hover:text-green"
        >
          Open on Cal.com
        </a>
      </div>
      {open && (
        <div className="mt-4 h-[640px] overflow-hidden rounded-xl">
          <Cal
            calLink={calLink}
            config={{ theme: "dark" }}
            style={{ width: "100%", height: "100%", overflow: "scroll" }}
          />
        </div>
      )}
    </div>
  );
}
