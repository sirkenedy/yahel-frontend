import { ConsolePage, ConsolePlaceholder, FlowButton } from '@yahel/ui';
import { useId } from 'react';
import { consoleMessages, subscribeMessages as m } from './messages';
import { crumbsOf } from './nav-tree';

/**
 * Every page of the console until the workspace's free trial starts: the Billing board's layout asking for the
 * trial. Checkout comes with payments (Phase 4), so the button is drawn, off, with its reason.
 */
export function SubscribePage({ slot, organisation }: { slot: string; organisation: string }) {
  const why = useId();
  return (
    <ConsolePage crumbs={crumbsOf(slot, 'subs')} crumbsLabel={consoleMessages.crumbs} title={m.title}>
      <ConsolePlaceholder
        icon="card"
        look="section"
        title={m.heading}
        action={
          <>
            <FlowButton variant="primary" isDisabled aria-describedby={why}>
              {m.action}
            </FlowButton>
            <span id={why} className="ws-console-hidden">
              {m.actionWhy}
            </span>
          </>
        }
      >
        {m.body(organisation)}
      </ConsolePlaceholder>
    </ConsolePage>
  );
}
