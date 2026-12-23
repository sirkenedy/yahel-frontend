import type { AccountSection } from '@yahel/ui';
import { accountAreaMessages as m } from './area-messages';

/**
 * The sections of the account for the account in `slot`, in the side menu's order. Only sections that exist are listed:
 * Home and Personal info join here when they are built. The first is where the account opens.
 */
export const accountSections = (slot: string, recommendations = 0): AccountSection[] => [
  { id: 'security', label: m.sections.security, icon: 'lock', href: `/u/${slot}/security`, ...(recommendations ? { badge: { text: String(recommendations), label: m.recommendations(recommendations) } } : {}) },
  { id: 'linked-apps', label: m.sections.linkedApps, icon: 'apps', href: `/u/${slot}/linked-apps` },
];

/** The section a page belongs to, by its address. */
export const sectionOf = (sections: readonly AccountSection[], pathname: string) => sections.find((section) => pathname === section.href || pathname.startsWith(`${section.href}/`))?.id ?? null;

/**
 * Where another account opens from inside the area: the same section, for its slot. An item's own page (an app) is
 * the other account's to have or not, so its section's start is where it lands.
 */
export const sameSectionFor = (slot: string, next: string, pathname: string) => {
  const id = sectionOf(accountSections(slot), pathname);
  const sections = accountSections(next);
  return (sections.find((section) => section.id === id) ?? sections[0]!).href;
};
