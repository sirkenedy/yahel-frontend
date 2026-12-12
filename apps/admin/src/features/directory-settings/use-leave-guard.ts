import { useBlocker } from '@tanstack/react-router';
import { useState } from 'react';
import { isLeaving, resolvePending } from './guard';
import type { Pending } from './guard';

/**
 * Asks before unsaved changes are lost: on leaving the page or the browser tab, on switching unit, group, user or tab
 * (each is a change of address), and before an action on the page that would drop the draft (`guard`).
 */
export function useLeaveGuard(isDirty: boolean, clearDraft: () => void) {
  const blocker = useBlocker({ shouldBlockFn: ({ current, next }) => isDirty && isLeaving(current, next), enableBeforeUnload: () => isDirty, withResolver: true });
  const [action, setAction] = useState<(() => void) | null>(null);
  const pending: Pending = blocker.status === 'blocked' ? { kind: 'navigation' } : action ? { kind: 'action', run: action } : null;
  const handlers = { clearDraft, proceed: () => blocker.proceed?.(), reset: () => blocker.reset?.() };
  return {
    /** Runs `run` now, or once the draft is discarded. */
    guard: (run: () => void) => (isDirty ? setAction(() => run) : run()),
    isAsking: pending !== null,
    keep: () => {
      resolvePending(pending, 'keep', handlers);
      setAction(null);
    },
    discard: () => {
      setAction(null);
      resolvePending(pending, 'discard', handlers);
    },
  };
}
