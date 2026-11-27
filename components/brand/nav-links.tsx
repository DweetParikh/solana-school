"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";

type ListProps = { items: NavItem[]; vertical?: boolean; onNavigate?: () => void };

export function NavLinkList({
  items,
  pathname,
  vertical = false,
  onNavigate,
}: ListProps & { pathname?: string }) {
  return (
    <ul className={cn("flex gap-1.5", vertical && "flex-col")}>
      {items.map((item) => {
        const active = pathname !== undefined && isActive(item, pathname);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "block rounded-full px-3.5 py-2 font-mono text-[12.5px] tracking-[0.12em] uppercase transition-colors",
                active ? "bg-green text-ink" : "text-muted hover:bg-bg-raised hover:text-cream",
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function NavLinks(props: ListProps) {
  return <NavLinkList {...props} pathname={usePathname()} />;
}
