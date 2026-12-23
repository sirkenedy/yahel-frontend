import type { SecurityEvent } from '@yahel/api-client';
import { AccountStatus, FlowTag } from '@yahel/ui';
import { needsChecking } from '../events/events';
import { securityMessages as m } from '../messages';

/** "New" until an event is opened, and "Check this" for a new sign-in nobody has answered. */
export function EventTags({ event }: { event: SecurityEvent }) {
  if (!event.isNew && !needsChecking(event)) return null;
  return (
    <>
      {event.isNew ? (
        <AccountStatus tone="accent" pill>
          {m.newTag}
        </AccountStatus>
      ) : null}
      {needsChecking(event) ? <FlowTag tone="warning">{m.checkThis}</FlowTag> : null}
    </>
  );
}
