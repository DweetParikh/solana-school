import Link from "next/link";
// Simple Icons no longer includes LinkedIn, so its glyph comes from Font Awesome.
import { FaLinkedinIn } from "react-icons/fa6";
import { SiDiscord, SiInstagram, SiX, SiYoutube } from "react-icons/si";
import { BrushHeading } from "./brush-heading";
import { FoundationLogo } from "./foundation-logo";
import { PillButton } from "./pill-button";
import { CodeSnippet } from "./stickers";

export type SocialPlatform = "x" | "youtube" | "linkedin" | "discord" | "instagram";
export type SocialLink = { platform: SocialPlatform; url: string };
export type FooterLink = { label: string; href: string };

const socials = {
  x: { label: "X", Icon: SiX },
  youtube: { label: "YouTube", Icon: SiYoutube },
  linkedin: { label: "LinkedIn", Icon: FaLinkedinIn },
  discord: { label: "Discord", Icon: SiDiscord },
  instagram: { label: "Instagram", Icon: SiInstagram },
};

/** The staff area is deliberately never linked from here. */
const learn: FooterLink[] = [
  { label: "Syllabus", href: "/syllabus" },
  { label: "Schedule", href: "/schedule" },
  { label: "Updates", href: "/updates" },
  { label: "FAQ", href: "/faq" },
];
const community: FooterLink[] = [
  { label: "Reviews", href: "/reviews" },
  { label: "People", href: "/people" },
  { label: "Apply", href: "/apply" },
];
const small: FooterLink[] = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Sign in", href: "/login" },
];

function Column({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <div>
      <h2 className="font-mono text-xs tracking-[0.2em] text-dim uppercase">{title}</h2>
      <ul className="mt-4 space-y-2.5">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="text-[15px] text-muted hover:text-green">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SiteFooter({
  socialLinks,
  discordUrl,
  year,
  classes = [],
  tagline = "Hands-on Solana developer classes by Solana Foundation.",
  heading = "Come curious.\nLeave shipping.",
  text = "Questions any time on Discord · see you in class!",
}: {
  socialLinks: SocialLink[];
  discordUrl: string;
  year: number;
  /** The current and upcoming classes. */
  classes?: FooterLink[];
  tagline?: string;
  heading?: string;
  text?: string;
}) {
  return (
    <footer className="relative mt-28 overflow-hidden border-t border-border-subtle bg-bg-deep">
      <CodeSnippet className="absolute top-10 left-[3%] hidden text-line lg:block">
        {'"writable": {\n"data": { "seed" }'}
      </CodeSnippet>
      <div className="wrap pt-20 text-center">
        <BrushHeading size="lg">
          <span className="whitespace-pre-line">{heading}</span>
        </BrushHeading>
        <p className="mt-8 text-lg text-muted">{text}</p>
        <div className="mt-7">
          <PillButton href={discordUrl}>Join the Discord</PillButton>
        </div>
      </div>

      <div className="wrap pb-10">
        <div className="mt-16 grid gap-12 border-t border-border-subtle pt-12 lg:grid-cols-[1.2fr_1.6fr_auto]">
          <div>
            <Link href="/" className="inline-block">
              <FoundationLogo />
            </Link>
            <p className="mt-6 max-w-xs text-[15px] text-muted">{tagline}</p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {classes.length > 0 && <Column title="Classes" links={classes} />}
            <Column title="Learn" links={learn} />
            <Column title="Community" links={community} />
          </nav>
          <ul aria-label="Social media" className="-ml-2.5 flex flex-wrap content-start gap-1">
            {socialLinks.map(({ platform, url }) => {
              const { label, Icon } = socials[platform];
              return (
                <li key={platform}>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Solana School on ${label}`}
                    className="grid size-10 place-items-center rounded-full text-muted transition-colors hover:text-green"
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </a>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-border-subtle pt-6 font-mono text-xs tracking-[0.08em] text-dim">
          <p>© {year} Solana Foundation · Solana School</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {small.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-muted hover:text-green">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
