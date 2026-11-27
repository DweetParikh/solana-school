"use client";

import { Suspense, useState } from "react";
import { Menu } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { NavItem } from "@/lib/nav";
import { NavLinkList, NavLinks } from "./nav-links";

export function MobileNav({
  items,
  className,
  children,
}: {
  items: NavItem[];
  className?: string;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <div className={className}>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger
          className="grid h-10 w-11 cursor-pointer place-items-center rounded-[10px] border-2 border-line"
          aria-label="Open menu"
        >
          <Menu className="size-5" />
        </SheetTrigger>
        <SheetContent className="items-start gap-6 px-5 pt-14 pb-6">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Site navigation</SheetDescription>
          <nav aria-label="Main" className="w-full">
            <Suspense fallback={<NavLinkList items={items} vertical onNavigate={close} />}>
              <NavLinks items={items} vertical onNavigate={close} />
            </Suspense>
          </nav>
          {children}
        </SheetContent>
      </Sheet>
    </div>
  );
}
