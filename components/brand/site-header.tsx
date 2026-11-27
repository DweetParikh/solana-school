import { Suspense } from "react";
import Link from "next/link";
import type { NavItem } from "@/lib/nav";
import { LogoMark } from "./logo-mark";
import { MobileNav } from "./mobile-nav";
import { NavLinkList, NavLinks } from "./nav-links";
import { PillButton } from "./pill-button";

export function SiteHeader({
  items,
  discordUrl,
  userMenu,
}: {
  items: NavItem[];
  discordUrl: string;
  /** Signed-in avatar menu (added with auth). */
  userMenu?: React.ReactNode;
}) {
  const discord = (
    <PillButton href={discordUrl} size="sm">
      Join Discord
    </PillButton>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-bg/80 backdrop-blur-md">
      <div className="wrap flex h-[68px] items-center gap-7">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-mono text-[13px] font-semibold tracking-[0.16em] whitespace-nowrap text-green"
        >
          <LogoMark className="size-[26px]" />
          SOLANA SCHOOL
        </Link>
        <nav aria-label="Main" className="ml-auto hidden lg:block">
          <Suspense fallback={<NavLinkList items={items} />}>
            <NavLinks items={items} />
          </Suspense>
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          {discord}
          {userMenu}
        </div>
        <MobileNav items={items} className="ml-auto lg:hidden">
          {discord}
          {userMenu}
        </MobileNav>
      </div>
    </header>
  );
}
