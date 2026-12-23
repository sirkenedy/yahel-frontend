import { isConfirmChange } from '@yahel/auth';
import type { ConfirmChange } from '@yahel/auth';

// Kept apart from `confirm.tsx` so the route that reads the address doesn't bring the rest into the first load.

/** What the address says on the way back from "Confirm it's you". */
export interface ConfirmReturnSearch {
  confirmed?: true;
  resume?: ConfirmChange;
  target?: string;
}

/** Reads the way back from the address; anything else there is dropped. A target is an id: letters, digits, `-` and `_`. */
export const confirmReturnOf = (search: Record<string, unknown>): ConfirmReturnSearch => ({
  ...(search.confirmed === 1 || search.confirmed === '1' || search.confirmed === true ? { confirmed: true as const } : {}),
  ...(isConfirmChange(search.resume) ? { resume: search.resume } : {}),
  ...(typeof search.target === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(search.target) ? { target: search.target } : {}),
});

/** The path the challenge holds: this page, and what to finish once back. */
export const returnPathOf = (pathname: string, change: ConfirmChange, target?: string) => `${pathname.replace(/\/$/, '')}?confirmed=1&resume=${change}${target ? `&target=${target}` : ''}`;

