import Link from "next/link";
import { FaDiscord, FaInstagram, FaLinkedinIn, FaXTwitter } from "react-icons/fa6";
import { BrushHeading } from "./brush-heading";
import { PillButton } from "./pill-button";
import { CodeSnippet } from "./stickers";

export type SocialPlatform = "x" | "linkedin" | "discord" | "instagram";
export type SocialLink = { platform: SocialPlatform; url: string };

const socials = {
  x: { label: "X", Icon: FaXTwitter },
  linkedin: { label: "LinkedIn", Icon: FaLinkedinIn },
  discord: { label: "Discord", Icon: FaDiscord },
  instagram: { label: "Instagram", Icon: FaInstagram },
};

/** The staff area is deliberately never linked from here. */
const links = [
  ["Syllabus", "/syllabus"],
  ["Schedule", "/schedule"],
  ["Updates", "/updates"],
  ["FAQ", "/faq"],
  ["Apply", "/apply"],
  ["Sign in", "/login"],
] as const;

export function SiteFooter({
  socialLinks,
  discordUrl,
  heading = "Come curious.\nLeave shipping.",
  text = "Questions any time on Discord · see you in class!",
}: {
  socialLinks: SocialLink[];
  discordUrl: string;
  heading?: string;
  text?: string;
}) {
  return (
    <footer className="relative mt-28 overflow-hidden border-t-2 border-line bg-bg-deep">
      <CodeSnippet className="absolute top-10 left-[3%] hidden text-[#3a3a3a] lg:block">
        {'"writable": {\n"data": { "seed" }'}
      </CodeSnippet>
      <div className="wrap pt-20 pb-10 text-center">
        <BrushHeading size="lg">
          <span className="whitespace-pre-line">{heading}</span>
        </BrushHeading>
        <p className="mt-8 text-lg text-muted">{text}</p>
        <div className="mt-7">
          <PillButton href={discordUrl}>Join the Discord</PillButton>
        </div>

        <ul className="mt-10 flex justify-center gap-3">
          {socialLinks.map(({ platform, url }) => {
            const { label, Icon } = socials[platform];
            return (
              <li key={platform}>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="grid size-11 place-items-center rounded-full border-2 border-line transition-colors hover:border-green hover:text-green"
                >
                  <Icon className="size-[18px]" aria-hidden="true" />
                </a>
              </li>
            );
          })}
        </ul>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-dashed border-[#333] pt-6 font-mono text-xs tracking-[0.08em] text-dim">
          <p>Solana School · Come curious. Leave shipping.</p>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="text-muted hover:text-green">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}
