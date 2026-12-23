import type { UseQueryResult } from '@tanstack/react-query';
import { AccountPage, FlowButton, FlowNotice } from '@yahel/ui';
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { accountAreaMessages } from '../area-messages';
import { securityMessages as m } from './messages';
import { LoadFailed, Loading } from './states';

export interface SecurityScreenProps {
  title: string;
  lede?: string;
  /** Where Back leads; the overview has none. */
  back?: string;
  /** A change of this value puts focus back on the title, as after the control that had it went away. */
  focusKey?: unknown;
  children: ReactNode;
}

/**
 * Every page of Security and sign-in: its title (the tab's title too, focused when it opens), the way back, and its
 * sections. Each page is this, then `Loaded` for what it reads, then its own parts.
 */
export function SecurityScreen({ title, lede, back, focusKey, children }: SecurityScreenProps) {
  useEffect(() => {
    document.title = accountAreaMessages.pageTitle(title);
  }, [title]);
  return (
    <AccountPage title={title} lede={lede} back={back ? { href: back, label: m.back } : undefined} focusKey={focusKey}>
      {children}
    </AccountPage>
  );
}

/** What a page reads: waiting, then the page, or what went wrong with a way to try again. */
export function Loaded<Data>({ query, failedTitle, children }: { query: UseQueryResult<Data>; failedTitle?: string; children: (data: Data) => ReactNode }) {
  if (query.data !== undefined) return children(query.data);
  if (query.isPending) return <Loading />;
  return <LoadFailed title={failedTitle} onRetry={() => void query.refetch()} />;
}

/** A part of a page whose own read failed: what happened, and a way to try again; the rest of the page stays. */
export function PartFailed({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <FlowNotice
      tone="danger"
      actions={
        <FlowButton variant="quiet" size="small" onPress={onRetry}>
          {m.tryAgain}
        </FlowButton>
      }
    >
      {text}
    </FlowNotice>
  );
}

/** What a change that failed says: too many tries, the confirm that couldn't start, or anything else. */
export const failureText = (error: unknown, isTooMany: (error: unknown) => boolean) => (error ? (isTooMany(error) ? m.tooMany : m.failed) : null);
