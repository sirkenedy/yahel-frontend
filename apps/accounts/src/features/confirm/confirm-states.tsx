import { FlowButton, FlowLink, FlowState } from '@yahel/ui';
import { useEffect } from 'react';
import { confirmMessages as m } from './messages';

export type ConfirmStateKind = 'expired' | 'signed-out' | 'unavailable';

export interface ConfirmStatesProps {
  kind: ConfirmStateKind;
  /** Yahel Account, where the change can be tried again. */
  accountHref: string;
  /** Sign-in for the account the challenge is for. */
  signInHref: string;
  onRetry: () => void;
}

/**
 * What takes a step's place when the challenge can't be answered here: it has expired or been used, the account isn't
 * signed in in this browser, or it could not be read. Each offers a way on.
 */
export function ConfirmStates({ kind, accountHref, signInHref, onRetry }: ConfirmStatesProps) {
  const title = kind === 'expired' ? m.expiredTitle : kind === 'signed-out' ? m.signedOutTitle : m.loadFailedTitle;
  useEffect(() => {
    document.title = m.pageTitle(title);
  }, [title]);

  if (kind === 'expired') {
    return (
      <FlowState tone="info" icon="clock" title={title} lede={m.expiredLede} actions={<FlowLink variant="primary" href={accountHref}>{m.backToAccount}</FlowLink>} />
    );
  }
  if (kind === 'signed-out') {
    return <FlowState tone="info" icon="sign-in" title={title} lede={m.signedOutLede} actions={<FlowLink variant="primary" href={signInHref}>{m.signIn}</FlowLink>} />;
  }
  return (
    <FlowState
      tone="danger"
      title={title}
      lede={m.loadFailedLede}
      actions={
        <FlowButton variant="primary" onPress={onRetry}>
          {m.tryAgain}
        </FlowButton>
      }
    />
  );
}
