import { AccountEmpty, FlowButton, FlowLink, FlowWaiting } from '@yahel/ui';
import { linkedAppsMessages as m } from './messages';

export const Loading = () => <FlowWaiting title={m.loading}>{null}</FlowWaiting>;

/** A read that failed: what happened, and a way to try again. */
export function LoadFailed({ title, onRetry }: { title: string; onRetry: () => void }) {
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

/** An app this account hasn't linked, or no longer has: back to the list. */
export function NotLinked({ listHref }: { listHref: string }) {
  return (
    <AccountEmpty
      icon="apps"
      title={m.notFoundTitle}
      action={
        <FlowLink href={listHref} variant="quiet">
          {m.backToList}
        </FlowLink>
      }
    >
      {m.notFoundLede}
    </AccountEmpty>
  );
}
