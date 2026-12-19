import { AccountEmpty, FlowButton, FlowWaiting } from '@yahel/ui';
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
