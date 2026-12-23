import { useInfiniteQuery } from '@tanstack/react-query';
import type { SecurityEvent } from '@yahel/api-client';
import { AccountEmpty, AccountEventLink, AccountRows, FlowButton } from '@yahel/ui';
import { useState } from 'react';
import { useSecurity } from '../context';
import { timeOf } from '../events/events';
import { securityMessages as m } from '../messages';
import { PartFailed, SecurityScreen } from '../page';
import { eventsQuery } from '../queries';
import { placeName } from '../security';
import { Loading, LoadFailed } from '../states';
import { byDay } from './activity';
import { EventTags } from './event-tags';
import { activityMessages as a } from './messages';
import { UnfamiliarDialog } from './unfamiliar-dialog';

/** Recent security activity (boards 68 and 69): the last 28 days by day, a page at a time. */
export function ActivityPage() {
  const { security, account, path } = useSecurity();
  const events = useInfiniteQuery(eventsQuery(security, account));
  const [asking, setAsking] = useState(false);
  const list = events.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <SecurityScreen title={a.title} back={path()} lede={a.lede}>
      <div className="ws-acct-actions" data-start>
        <FlowButton variant="quiet" onPress={() => setAsking(true)}>
          {a.unfamiliar.open}
        </FlowButton>
      </div>
      {events.data ? (
        list.length ? (
          <Days events={list} />
        ) : (
          <AccountEmpty icon="shield-check" title={a.noneTitle}>
            {a.noneText}
          </AccountEmpty>
        )
      ) : events.isPending ? (
        <Loading />
      ) : (
        <LoadFailed onRetry={() => void events.refetch()} />
      )}
      {events.isFetchNextPageError ? <PartFailed text={a.moreFailed} onRetry={() => void events.fetchNextPage()} /> : null}
      {events.hasNextPage && !events.isFetchNextPageError ? (
        <div className="ws-acct-actions" data-start>
          <FlowButton variant="quiet" isPending={events.isFetchingNextPage} pendingLabel={a.moreLoading} onPress={() => void events.fetchNextPage()}>
            {a.more}
          </FlowButton>
        </div>
      ) : null}
      <UnfamiliarDialog isOpen={asking} onClose={() => setAsking(false)} />
    </SecurityScreen>
  );
}

function Days({ events }: { events: readonly SecurityEvent[] }) {
  const { eventPath, locale } = useSecurity();
  return byDay(events, new Date(), locale).map((day) => (
    <div key={day.key} className="ws-acct-activity">
      <h2>{day.label}</h2>
      <AccountRows label={day.label}>
        {day.events.map((event) => (
          <AccountEventLink
            key={event.id}
            href={eventPath(event.id)}
            time={timeOf(event.createdAt, locale)}
            title={m.events.title(event.kind, event.deviceName)}
            tags={<EventTags event={event} />}
            place={placeName(event.location, locale)}
            system={event.os}
          />
        ))}
      </AccountRows>
    </div>
  ));
}
