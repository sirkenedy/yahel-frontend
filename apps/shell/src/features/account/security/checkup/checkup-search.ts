// Kept apart from the checkup's page so the route that reads the address doesn't bring the page into the first load.

/** The checkup's sections, in their order on the page. */
export const CHECKUP_SECTIONS = ['signin', 'devices', 'activity', 'apps'] as const;
export type CheckupSection = (typeof CHECKUP_SECTIONS)[number];

export interface CheckupSearch {
  /** The section to open first, as "Secure your account" asks for the devices. */
  open?: CheckupSection;
}

export const checkupSearchOf = (search: Record<string, unknown>): CheckupSearch => (CHECKUP_SECTIONS.includes(search.open as CheckupSection) ? { open: search.open as CheckupSection } : {});

/**
 * The section to open first: the one the address names, or the devices on the way back from "Confirm it's you" for
 * signing one out, so the change finishes where it started.
 */
export const sectionOf = (search: CheckupSearch, returning: string | null = null): CheckupSection | null =>
  search.open ?? (returning === 'device-sign-out' || returning === 'secure-account' ? 'devices' : null);
