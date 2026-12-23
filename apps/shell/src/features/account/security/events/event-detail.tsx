import type { SecurityEventDetails } from '@yahel/api-client';
import { AccountCard, AccountDeviceSummary, AccountStatus, FlowButton, FlowLink, FlowNotice } from '@yahel/ui';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { placeName } from '../security';
import { eventDeviceIcon, eventDeviceOf, eventWhen, eventWording } from './events';
import { eventsMessages as e } from './messages';

export interface EventDetailProps {
  event: SecurityEventDetails;
  /** What went wrong with the last answer. */
  failure: string | null;
  /** The answer being sent, whose button shows it. */
  answering: 'yes' | 'no' | null;
  onYes: () => void;
  onNo: () => void;
}

/**
 * One event as its page draws it: when, what it means, the device it came from, and the question, or the answer it got.
 * The heading is the page's title.
 */
export function EventDetail({ event, failure, answering, onYes, onNo }: EventDetailProps) {
  const { path, locale } = useSecurity();
  const { text } = eventWording(event);
  const device = eventDeviceOf(event);
  const deviceName = event.device?.name ?? event.deviceName;
  const [page, manage] = e.manage[event.kind];
  return (
    <AccountCard>
      <div className="ws-acct-event">
        <p className="ws-acct-event__when">
          {eventWhen(event.createdAt, new Date(), locale)}
          {event.isNew ? (
            <AccountStatus tone="accent" pill>
              {m.newTag}
            </AccountStatus>
          ) : null}
        </p>
        <p>{text}</p>
        <AccountDeviceSummary icon={eventDeviceIcon(event.os)} name={event.os ?? m.unknownDevice} lines={[deviceName, placeName(event.location ?? event.device?.location, locale)].filter(Boolean)}>
          {device === 'this' ? <AccountStatus tone="accent">{e.thisDevice}</AccountStatus> : device === 'gone' && event.device ? <AccountStatus tone="warning">{e.signedOut}</AccountStatus> : null}
        </AccountDeviceSummary>
        {event.state === 'open' ? (
          <>
            <p className="ws-acct-event__question">{e.question}</p>
            {failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
            <div className="ws-acct-event__answers">
              <FlowButton variant="destructive" icon="close" isPending={answering === 'no'} onPress={onNo}>
                {e.no}
              </FlowButton>
              <FlowButton variant="quiet" icon="check" isPending={answering === 'yes'} onPress={onYes}>
                {e.yes}
              </FlowButton>
            </div>
          </>
        ) : (
          <AccountStatus tone="success" icon="check-circle">
            {event.state === 'recognised' ? e.confirmed : device === 'gone' ? e.securedGone(deviceName ?? m.unknownDevice) : e.securedHere}
          </AccountStatus>
        )}
        <FlowLink href={path(page)} arrow>
          {manage}
        </FlowLink>
      </div>
    </AccountCard>
  );
}
