/** The palette, gradients and fonts (UI_PROMPT §2 and §3). Development only. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { contrast, parseTokens } from "@/lib/tokens";

const shades = (name: string) => [`--${name}`, `--${name}-light`, `--${name}-dark`];

const groups = [
  {
    title: "Primary",
    tokens: [
      "--sol-green",
      "--sol-green-alt",
      "--sol-green-light",
      "--sol-green-dark",
      "--sol-purple",
      "--sol-purple-light",
      "--sol-purple-dark",
    ],
  },
  {
    title: "Extended: base, light, dark",
    tokens: ["salt", "tide", "sky", "dawn", "charge", "coral", "beach", "kelp"].flatMap(shades),
    threes: true,
  },
  {
    title: "Web secondary",
    tokens: ["pink", "light-purple", "blue", "aqua", "lime", "yellow", "orange"].map(
      (name) => `--web-${name}`,
    ),
  },
  {
    title: "Neutrals",
    tokens: [
      "--bg",
      "--bg-raised",
      "--bg-sunken",
      "--border",
      "--text",
      "--text-muted",
      "--text-subtle",
    ],
  },
];

const gradients = ["--sol-gradient", "--grad-2", "--grad-3", "--grad-4", "--grad-5"];

/** Text colours as used on the page background, with their contrast. */
const textColours = [
  ["--text", "text-cream"],
  ["--text-muted", "text-muted"],
  ["--sol-green", "text-green"],
  ["--sol-purple-light", "text-purple-light"],
  ["--beach-light", "text-yellow"],
  ["--coral", "text-orange"],
  ["--tide-light", "text-ice"],
] as const;

const fonts = [
  {
    role: "--font-poster · Anton",
    use: "Giant poster headlines, brush headings and the class blob only",
    sample: "font-poster text-6xl uppercase",
  },
  {
    role: "--font-display · ABC Diatype Bold",
    use: "Other headings, team names, numbers, countdown and marquee",
    sample: "font-display text-5xl uppercase",
  },
  {
    role: "--font-body · ABC Diatype Regular, Medium, Bold",
    use: "Body text, 16–20px",
    sample: "font-sans text-2xl",
  },
  {
    role: "--font-mono · ABC Diatype Semi-Mono",
    use: "Navigation, tags, role lines and labels",
    sample: "font-mono text-xl tracking-[0.2em] uppercase",
  },
];

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="wrap pt-16">
      <h2 className="mb-8 border-b border-line pb-2 font-mono text-xs tracking-[0.2em] text-muted uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Foundations() {
  const values = parseTokens(readFileSync(path.join(process.cwd(), "app", "globals.css"), "utf8"));

  return (
    <>
      <Block title="Colour palette">
        {groups.map((group) => (
          <div key={group.title} className="mb-8">
            <h3 className="mb-3 font-bold">{group.title}</h3>
            <ul
              className={`grid gap-3 ${group.threes ? "grid-cols-3 lg:grid-cols-6" : "grid-cols-2 sm:grid-cols-4 lg:grid-cols-7"}`}
            >
              {group.tokens.map((token) => (
                <li key={token}>
                  <div
                    className="h-16 rounded-lg border border-line"
                    style={{ background: `var(${token})` }}
                  />
                  <p className="mt-1 font-mono text-xs break-all">{token}</p>
                  <p className="font-mono text-xs text-muted">{values.get(token) ?? "missing"}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Block>

      <Block title="Gradients">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {gradients.map((token) => (
            <li key={token}>
              <div className="h-20 rounded-lg" style={{ backgroundImage: `var(${token})` }} />
              <p className="mt-1 font-mono text-xs text-muted">{token}</p>
            </li>
          ))}
        </ul>
      </Block>

      <Block title="Text colours · contrast on the page background">
        <ul className="grid gap-3 sm:grid-cols-2">
          {textColours.map(([token, className]) => (
            <li key={token} className={className}>
              {token} — the quick brown fox ·{" "}
              {contrast(values.get(token)!, values.get("--bg")!).toFixed(1)}:1
            </li>
          ))}
        </ul>
        <p className="mt-6 flex flex-wrap gap-3 font-bold">
          <span className="rounded-full bg-green px-4 py-2 text-ink">Dark text on green</span>
          <span className="rounded-full bg-yellow px-4 py-2 text-ink">
            Dark text on Light Beach
          </span>
        </p>
      </Block>

      <Block title="Fonts">
        <ul className="space-y-8">
          {fonts.map((font) => (
            <li key={font.role}>
              <p className={font.sample}>Come curious. Leave shipping. 1234567890</p>
              <p className="mt-2 font-mono text-xs text-muted">
                {font.role} · {font.use}
              </p>
            </li>
          ))}
        </ul>
      </Block>
    </>
  );
}
