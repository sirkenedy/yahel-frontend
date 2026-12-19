import type { AccountSection } from '@yahel/ui';
import { accountAreaMessages as m } from './area-messages';

/**
 * The sections of the account for the account in `slot`, in the side menu's order. Only sections that exist are listed:
 * Home, Personal info and Security and sign-in join here when they are built. The first is where the account opens.
 */
export const accountSections = (slot: string): AccountSection[] => [{ id: 'linked-apps', label: m.sections.linkedApps, icon: 'apps', href: `/u/${slot}/account/linked-apps` }];

/** The section a page belongs to, by its address. */
export const sectionOf = (sections: readonly AccountSection[], pathname: string) => sections.find((section) => pathname === section.href || pathname.startsWith(`${section.href}/`))?.id ?? null;
