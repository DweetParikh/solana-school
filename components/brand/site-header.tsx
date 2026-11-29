import { Suspense } from "react";
import Link from "next/link";
import type { NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { FoundationLogo } from "./foundation-logo";
import { MobileNav } from "./mobile-nav";
import { NavLinkList, NavLinks } from "./nav-links";
import { PillButton } from "./pill-button";

export function SiteHeader({
  items,
  discordUrl,
  userMenu,
  sublabel = "SCHOOL",
}: {
  items: NavItem[];
  discordUrl: string;
  /** Signed-in avatar menu (added with auth). */
  userMenu?: React.ReactNode;
  /** Shown after the logo, so visitors know this is the School. Empty hides it. */
  sublabel?: string;
}) {
  const discord = (
    <PillButton href={discordUrl} size="sm" className="shadow-hard-pill">
      Join Discord
    </PillButton>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-bg/85 backdrop-blur-md">
      <div aria-hidden="true" className="h-0.5 bg-sol-gradient" />
      {/* Tall enough to leave the logo's clear space above and below. */}
      <div className="wrap flex h-[72px] items-center gap-4 lg:h-[84px]">
        <Link href="/" className="flex items-center whitespace-nowrap">
          <FoundationLogo />
          {sublabel && (
            <span
              className={cn(
                "ml-6 flex items-center gap-3 lg:ml-7",
                // On phones, only a short label leaves room for the menu button.
                sublabel.length > 8 ? "max-sm:hidden" : "max-[359px]:hidden",
              )}
            >
              <span aria-hidden="true" className="h-5 w-px bg-white/20" />
              <span className="font-mono text-xs tracking-[0.2em] text-green uppercase">
                {sublabel}
              </span>
            </span>
          )}
        </Link>
        <nav aria-label="Main" className="ml-auto hidden xl:block">
          <Suspense fallback={<NavLinkList items={items} />}>
            <NavLinks items={items} />
          </Suspense>
        </nav>
        <div className="hidden items-center gap-3 xl:flex">
          {discord}
          {userMenu}
        </div>
        <MobileNav items={items} className="ml-auto xl:hidden">
          {discord}
          {userMenu}
        </MobileNav>
      </div>
    </header>
  );
}
