// Kept apart from `confirm.tsx` so the route that reads the address doesn't bring the rest into the first load.

/** What the address says on the way back from "Confirm it's you". */
export interface ConfirmReturnSearch {
  /** The one-time nonce the way back carries. Only the change held for it in this tab (`holdConfirm`) is finished. */
  confirmed?: string;
  /** The address carried a way back, genuine or not: it is taken out at once. */
  returning?: true;
}

const NONCE = /^[A-Za-z0-9_-]{16,64}$/;

/** Reads the way back from the address. A change or target named there is never read: what waits is in the tab, not the link. */
export const confirmReturnOf = (search: Record<string, unknown>): ConfirmReturnSearch => {
  const returning = ['confirmed', 'resume', 'target'].some((key) => key in search);
  const nonce = typeof search.confirmed === 'string' && NONCE.test(search.confirmed) ? search.confirmed : undefined;
  return { ...(nonce ? { confirmed: nonce } : {}), ...(returning ? { returning: true as const } : {}) };
};

/** The path the challenge holds: this page and the nonce its way back carries. */
export const returnPathOf = (pathname: string, nonce: string) => `${pathname.replace(/\/$/, '')}?confirmed=${nonce}`;
