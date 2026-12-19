import type { AccountSection } from '@yahel/ui';
import { accountMessages as m } from './messages';

/**
 * The sections of the account, in the side menu's order. Only sections that exist are listed: Home, Personal info and
 * Security and sign-in join here when they are built. The first is where the account opens.
 */
export const accountSections: readonly AccountSection[] = [{ id: 'linked-apps', label: m.sections.linkedApps, icon: 'apps', href: '/account/linked-apps' }];

export const firstSection = accountSections[0]!;

/** The section a page belongs to, by its address. */
export const sectionOf = (pathname: string) => accountSections.find((section) => pathname === section.href || pathname.startsWith(`${section.href}/`))?.id ?? null;
