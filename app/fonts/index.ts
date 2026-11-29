/**
 * The site's three font families (UI_PROMPT §3).
 *
 * ABC Diatype is licensed from Dinamo. The files are used exactly as supplied (the
 * licence rules out converting them), and are not committed to git: see README.md here.
 */
import localFont from "next/font/local";
import { Anton } from "next/font/google";

/** Headings and body text. */
export const diatype = localFont({
  src: [
    { path: "./ABCDiatype-Regular.otf", weight: "400" },
    { path: "./ABCDiatype-Medium.otf", weight: "500" },
    { path: "./ABCDiatype-Bold.otf", weight: "700" },
  ],
  variable: "--font-diatype",
  fallback: ["system-ui", "sans-serif"],
});

/** Navigation, tags and other small labels. */
export const diatypeMono = localFont({
  src: [
    { path: "./ABCDiatypeSemi-Mono-Regular.otf", weight: "400" },
    { path: "./ABCDiatypeSemi-Mono-Medium.otf", weight: "500" },
    { path: "./ABCDiatypeSemi-Mono-Bold.otf", weight: "700" },
  ],
  variable: "--font-diatype-mono",
  fallback: ["ui-monospace", "monospace"],
  // The automatic size-matched fallback is for proportional text.
  adjustFontFallback: false,
});

/** Only for the giant poster headlines: ABC Diatype has no condensed display face. */
export const anton = Anton({ weight: "400", subsets: ["latin"], variable: "--font-anton" });
