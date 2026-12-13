/** A place in the app: its path and its search, as the router reads them. */
interface Place {
  pathname: string;
  search: unknown;
}

const canonical = (search: unknown): string => {
  if (!search || typeof search !== 'object') return JSON.stringify(search ?? null);
  const entries = Object.entries(search as Record<string, unknown>).filter(([, value]) => value !== undefined);
  return JSON.stringify(entries.sort(([a], [b]) => a.localeCompare(b)));
};

/** Whether going from `current` to `next` leaves what is being edited: another page, or another unit, group, user or tab. */
export const isLeaving = (current: Place, next: Place) => current.pathname !== next.pathname || canonical(current.search) !== canonical(next.search);

/**
 * What the unsaved-changes question is waiting on: a navigation the router held back, or an action on the page (adding
 * a group) that runs once the draft is discarded. Keep editing drops it; Discard clears the draft first, then lets it go.
 */
export type Pending = { kind: 'navigation' } | { kind: 'action'; run: () => void } | null;

export function resolvePending(pending: Pending, choice: 'keep' | 'discard', handlers: { clearDraft: () => void; proceed: () => void; reset: () => void }) {
  if (!pending) return;
  if (choice === 'keep') {
    if (pending.kind === 'navigation') handlers.reset();
    return;
  }
  handlers.clearDraft();
  if (pending.kind === 'navigation') handlers.proceed();
  else pending.run();
}
