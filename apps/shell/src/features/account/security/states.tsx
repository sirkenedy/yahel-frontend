import { AccountEmpty, FlowButton, FlowWaiting } from '@yahel/ui';
import { useCallback, useRef } from 'react';
import { securityMessages as m } from './messages';

export const Loading = () => <FlowWaiting title={m.loading}>{null}</FlowWaiting>;

/** A read that failed: what happened, and a way to try again. */
export function LoadFailed({ title = m.loadFailedTitle, onRetry }: { title?: string; onRetry: () => void }) {
  return (
    <AccountEmpty
      icon="alert"
      title={title}
      action={
        <FlowButton variant="primary" onPress={onRetry}>
          {m.tryAgain}
        </FlowButton>
      }
    >
      {m.loadFailedLede}
    </AccountEmpty>
  );
}

/**
 * One request per press: `press(start)` runs `start` unless the last one has not settled, so a second press that lands
 * before the busy state is drawn sends nothing. What `start` answers is the mutation's to show.
 */
export function useOnePress() {
  const busy = useRef(false);
  return useCallback((start: () => Promise<unknown>) => {
    if (busy.current) return;
    busy.current = true;
    start()
      .catch(() => undefined)
      .finally(() => {
        busy.current = false;
      });
  }, []);
}
