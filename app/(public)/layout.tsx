import { Suspense } from "react";
import { UserMenu } from "@/components/auth/user-menu";
import { SiteFooter } from "@/components/brand/site-footer";
import { SiteHeader } from "@/components/brand/site-header";
import { getSite } from "@/lib/data/public";
import { env } from "@/lib/env";
import type { NavItem } from "@/lib/nav";
import { safeUrl } from "@/lib/urls";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const { cohorts, next, current, copy, sublabel, year, socialLinks } = await getSite();
  // The footer lists the upcoming class and the current one, once if they're the same.
  const footerClasses = [...new Set([next, current])].flatMap((cohort) =>
    cohort ? [{ label: cohort.name, href: `/class/${cohort.slug}` }] : [],
  );

  const cohortTabs: NavItem[] = cohorts
    .filter((cohort) => cohort.featuredInNav)
    .sort((a, b) => a.navOrder - b.navOrder)
    .map((cohort) => {
      const page = `/class/${cohort.slug}`;
      const label = cohort.navLabel || cohort.name;
      // The next cohort's tab is the home page.
      return cohort.id === next?.id
        ? { label, href: "/", also: [page, `${page}/syllabus`] }
        : { label, href: page };
    });

  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-green px-4 py-2 font-bold text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <SiteHeader
        sublabel={sublabel}
        items={[
          ...cohortTabs,
          { label: "Reviews", href: "/reviews" },
          { label: "People", href: "/people" },
        ]}
        discordUrl={env.NEXT_PUBLIC_DISCORD_INVITE_URL}
        userMenu={
          // Reads the session cookie, so it streams in; the rest of the page stays cached.
          <Suspense fallback={null}>
            <UserMenu />
          </Suspense>
        }
      />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter
        socialLinks={socialLinks.filter((link) => safeUrl(link.url))}
        discordUrl={env.NEXT_PUBLIC_DISCORD_INVITE_URL}
        year={year}
        classes={footerClasses}
        tagline={copy.footerTagline}
        heading={copy.footerHeading}
        text={copy.footerText}
      />
    </>
  );
}
