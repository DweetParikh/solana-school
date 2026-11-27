export type NavItem = {
  label: string;
  href: string;
  /** Extra paths that also light up this tab, e.g. "/" for the upcoming cohort. */
  also?: string[];
};

export function isActive(item: NavItem, pathname: string) {
  return (
    pathname === item.href ||
    pathname.startsWith(`${item.href}/`) ||
    (item.also?.includes(pathname) ?? false)
  );
}
