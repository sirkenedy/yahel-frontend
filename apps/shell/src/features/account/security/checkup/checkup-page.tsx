import { useQuery } from '@tanstack/react-query';
import type { SecurityCheckup } from '@yahel/api-client';
import { AccountDisclosure, AccountDisclosures, AccountItem, AccountNote, AccountRow, AccountRows, AccountTiles, FlowButton, FlowLink } from '@yahel/ui';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { dayOf } from '../../linked-apps/linked-apps';
import { EventTags } from '../activity/event-tags';
import { UnfamiliarDialog } from '../activity/unfamiliar-dialog';
import { activityMessages } from '../activity/messages';
import { useReturningChange } from '../confirm';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { Loaded, SecurityScreen } from '../page';
import { checkupQuery, summaryQuery } from '../queries';
import { describeRecommendation } from '../recommendations';
import { placeName } from '../security';
import { firstOpen, sectionSummaries } from './checkup';
import type { SectionSummary } from './checkup';
import { sectionOf } from './checkup-search';
import type { CheckupSection } from './checkup-search';
import { CheckupApps } from './checkup-apps';
import { CheckupDevices } from './checkup-devices';
import { checkupMessages as c } from './messages';

/** The security checkup (boards 74 to 79): four sections that open in place, or "No issues found". */
export function CheckupPage({ open }: { open: CheckupSection | null }) {
  const { security, account, path } = useSecurity();
  const checkup = useQuery(checkupQuery(security, account));
  // Read as the page opens: the way back from "Confirm it's you" leaves the address before the checkup has loaded.
  const returning = useReturningChange();
  const [asked] = useState(() => open ?? sectionOf({}, returning));
  const count = checkup.data?.recommendations.length ?? 0;
  return (
    <SecurityScreen title={checkup.data ? c.title(count) : c.back} back={path()} lede={checkup.data ? c.lede(count) : undefined}>
      <Loaded query={checkup} failedTitle={c.loadFailedTitle}>
        {(data) => <Sections checkup={data} asked={asked} />}
      </Loaded>
    </SecurityScreen>
  );
}

function Sections({ checkup, asked }: { checkup: SecurityCheckup; asked: CheckupSection | null }) {
  const { slot } = useSecurity();
  const summaries = sectionSummaries(checkup);
  const [opened, setOpened] = useState<CheckupSection | null>(() => firstOpen(summaries, asked));
  return (
    <>
      <AccountDisclosures label={c.sectionsLabel}>
        {summaries.map((summary) => (
          <Section key={summary.id} summary={summary} isExpanded={opened === summary.id} onToggle={() => setOpened(opened === summary.id ? null : summary.id)}>
            {summary.id === 'signin' ? <SignInAndRecovery checkup={checkup} /> : null}
            {summary.id === 'devices' ? <CheckupDevices devices={checkup.devices.items} /> : null}
            {summary.id === 'activity' ? <Activity checkup={checkup} onUnfamiliar={() => setOpened('devices')} /> : null}
            {summary.id === 'apps' ? <CheckupApps apps={checkup.linkedApps.items} /> : null}
          </Section>
        ))}
      </AccountDisclosures>
      <div className="ws-acct-actions" data-center>
        <FlowLink href={`/u/${slot}/`} variant="primary">
          {c.continue}
        </FlowLink>
      </div>
    </>
  );
}

function Section({ summary, isExpanded, onToggle, children }: { summary: SectionSummary; isExpanded: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <AccountDisclosure
      title={summary.title}
      detail={summary.detail}
      marker={{ icon: summary.tone === 'warning' ? 'warning' : summary.tone === 'info' ? 'info' : 'check', tone: summary.tone }}
      isExpanded={isExpanded}
      onToggle={onToggle}
    >
      {children}
    </AccountDisclosure>
  );
}

/** The sign-in and recovery recommendations, worded once (`describeRecommendation`), each leading to its page. */
function SignInAndRecovery({ checkup }: { checkup: SecurityCheckup }) {
  const { security, account, path, linkedAppsPath } = useSecurity();
  const summary = useQuery(summaryQuery(security, account));
  const items = checkup.signInAndRecovery.recommendations.map((item) => describeRecommendation(item, summary.data?.recoveryEmail ?? null));
  if (!items.length) return <AccountNote icon="check-circle">{c.signIn.ok}</AccountNote>;
  return (
    <AccountTiles label={c.signIn.title}>
      {items.map((item) => (
        <AccountItem
          key={item.kind}
          icon="alert"
          iconTone="warning"
          title={item.title}
          detail={item.text}
          action={
            <FlowLink href={item.page === 'linked-apps' ? linkedAppsPath : path(item.page)} variant="quiet" size="small">
              {item.action}
            </FlowLink>
          }
        />
      ))}
    </AccountTiles>
  );
}

function Activity({ checkup, onUnfamiliar }: { checkup: SecurityCheckup; onUnfamiliar: () => void }) {
  const { path, eventPath, locale } = useSecurity();
  const [asking, setAsking] = useState(false);
  const now = new Date();
  return (
    <>
      {checkup.activity.items.length ? (
        <AccountRows label={c.activity.title}>
          {checkup.activity.items.map((event) => (
            <AccountRow
              key={event.id}
              href={eventPath(event.id)}
              title={m.events.title(event.kind, event.deviceName)}
              detail={m.events.when(dayOf(event.createdAt, locale, now), placeName(event.location, locale))}
              tags={<EventTags event={event} />}
            />
          ))}
        </AccountRows>
      ) : (
        <p className="ws-acct-note">{c.activity.empty}</p>
      )}
      <div className="ws-acct-actions" data-start>
        <FlowButton variant="quiet" size="small" onPress={() => setAsking(true)}>
          {activityMessages.unfamiliar.open}
        </FlowButton>
        <FlowLink href={path('activity')} variant="quiet" size="small">
          {c.activity.seeAll}
        </FlowLink>
      </div>
      <UnfamiliarDialog isOpen={asking} onClose={() => setAsking(false)} onSecure={onUnfamiliar} />
    </>
  );
}
