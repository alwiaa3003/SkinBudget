export interface NavItem {
  href: string;
  label: string;
}

/** Main navigation. Only pages that exist are listed. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/explore", label: "Explore products" },
  { href: "/profile", label: "My profile" },
  { href: "/#how-it-works", label: "How it works" },
];

export function isActive(pathname: string, href: string): boolean {
  if (href.includes("#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}
