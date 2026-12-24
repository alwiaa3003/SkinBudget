export interface NavItem {
  href: string;
  label: string;
}

/** Main navigation. Only pages that exist are listed. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/plan", label: "My plan" },
  { href: "/inventory", label: "My products" },
  { href: "/budget", label: "Budget" },
  { href: "/explore", label: "Explore products" },
];

/** Shown in the account menu and the mobile sheet, not the top bar. */
export const SECONDARY_NAV_ITEMS: NavItem[] = [
  { href: "/profile", label: "My profile" },
  { href: "/compare", label: "Compare products" },
  { href: "/#how-it-works", label: "How it works" },
];

export function isActive(pathname: string, href: string): boolean {
  if (href.includes("#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}
