import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import type { DeviceGroup, LinkedApp, SecurityEvent, SecuritySummary } from '@yahel/api-client';
import { AccountGroup, AccountRow, AccountRows, AppTile, FlowIcon, FlowTag } from '@yahel/ui';
import type { FlowIconName } from '@yahel/ui';
import type { ReactNode } from 'react';
import { dayOf } from '../../linked-apps/linked-apps';
import { linkedAppsQuery } from '../../linked-apps/queries';
import { useSecurity } from '../context';
import { needsChecking } from '../events/events';
import { securityMessages as m } from '../messages';
import { Loaded, PartFailed, SecurityScreen } from '../page';
import { deviceGroupsQuery, summaryQuery } from '../queries';
import { deviceFamilies, deviceIconOf, placeName } from '../security';
import type { DeviceFamilyRow } from '../security';

const o = m.overview;
/** How many linked apps the overview names before "See all linked apps". */
const APPS_SHOWN = 3;

/** Security and sign-in (board 19): recommendations, recent activity, how the account signs in, its devices and its linked apps. */
export function SecurityPage() {
  const { api, security, account } = useSecurity();
  // The three reads start together: the devices and linked apps don't wait for the summary.
  const summary = useQuery(summaryQuery(security, account));
  const groups = useQuery(deviceGroupsQuery(security, account));
  const apps = useQuery(linkedAppsQuery(api, account));
  return (
    <SecurityScreen title={m.title}>
      <Loaded query={summary}>{(data) => <Overview summary={data} groups={groups} apps={apps} />}</Loaded>
    </SecurityScreen>
  );
}

type DeviceGroupsRead = UseQueryResult<DeviceGroup[]>;
type LinkedAppsRead = UseQueryResult<LinkedApp[]>;

function Overview({ summary, groups, apps }: { summary: SecuritySummary; groups: DeviceGroupsRead; apps: LinkedAppsRead }) {
  return (
    <>
      <RecommendationsBanner count={summary.recommendations.length} />
      <RecentActivity events={summary.recentEvents} newCount={summary.newEventsCount} />
      <HowYouSignIn summary={summary} />
      <Devices groups={groups} />
      <LinkedApps apps={apps} />
    </>
  );
}

function RecommendationsBanner({ count }: { count: number }) {
  const { path } = useSecurity();
  return (
    <AccountRows label={count ? o.recommendationsTitle : o.allGoodTitle}>
      <AccountRow
        href={path('checkup')}
        tone={count ? 'warning' : 'success'}
        tile={<FlowIcon name={count ? 'shield' : 'shield-check'} />}
        title={count ? o.recommendationsTitle : o.allGoodTitle}
        detail={count ? o.recommendationsText(count) : o.allGoodText}
      />
    </AccountRows>
  );
}

function RecentActivity({ events, newCount }: { events: readonly SecurityEvent[]; newCount: number }) {
  const { path, eventPath, locale } = useSecurity();
  const now = new Date();
  return (
    <AccountGroup title={o.activityTitle}>
      <AccountRows label={o.activityTitle}>
        {events.map((event) => (
          <AccountRow
            key={event.id}
            href={eventPath(event.id)}
            flush
            title={m.events.title(event.kind, event.deviceName)}
            detail={m.events.when(dayOf(event.createdAt, locale, now), placeName(event.location, locale))}
            tags={needsChecking(event) ? <FlowTag tone="warning">{m.checkThis}</FlowTag> : null}
          />
        ))}
        <AccountRow href={path('activity')} flush title={o.reviewActivity} detail={events.length ? undefined : o.noActivity} tags={newCount ? <CountTag count={newCount} label={o.newEvents(newCount)} /> : null} />
      </AccountRows>
    </AccountGroup>
  );
}

/** A count in a grey pill, read with what it counts. */
function CountTag({ count, label }: { count: number; label: string }) {
  return (
    <FlowTag tone="neutral">
      <span aria-hidden="true">{o.count(count)}</span>
      <span className="ws-flow-hidden">{label}</span>
    </FlowTag>
  );
}

function HowYouSignIn({ summary }: { summary: SecuritySummary }) {
  const { path, locale } = useSecurity();
  const { password, twoStep, passkeys, backupCodes, recoveryEmail, recoveryPhone } = summary;
  const now = new Date();
  const firstPhone = twoStep.phones.find((phone) => phone.first) ?? twoStep.phones[0];
  const rows: { page: Parameters<typeof path>[0]; icon: FlowIconName; title: string; detail: ReactNode }[] = [
    { page: 'two-step', icon: 'shield', title: o.twoStep, detail: twoStep.on ? <FlowTag tone="success">{o.on}</FlowTag> : <FlowTag tone="neutral">{o.off}</FlowTag> },
    { page: 'passkeys', icon: 'passkey', title: o.passkeys, detail: passkeys.count ? o.passkeysCount(passkeys.count) : o.passkeysNone },
    { page: 'password', icon: 'key', title: o.password, detail: password.set ? (password.changedAt ? o.lastChanged(dayOf(password.changedAt, locale, now)) : undefined) : o.noPassword },
    { page: 'two-step/prompt', icon: 'phone-check', title: o.prompt, detail: o.promptNone },
    { page: 'two-step/authenticator', icon: 'qr', title: o.authenticator, detail: twoStep.methods.includes('totp') ? o.on : o.addAuthenticator },
    { page: 'two-step/phones', icon: 'phone-message', title: o.phones, detail: firstPhone ? o.phonesList(firstPhone.phone, twoStep.phones.length - 1) : o.addPhone },
    { page: 'two-step/backup-codes', icon: 'codes', title: o.backupCodes, detail: backupCodes.left ? o.codesLeft(backupCodes.left) : o.getBackupCodes },
    { page: 'recovery-phone', icon: 'phone', title: o.recoveryPhone, detail: recoveryPhone.set && recoveryPhone.value ? recoveryPhone.value : <Warning>{o.addRecoveryPhone}</Warning> },
    {
      page: 'recovery-email',
      icon: 'mail',
      title: o.recoveryEmail,
      detail: recoveryEmail.set && recoveryEmail.value ? recoveryEmail.verified === false ? <Warning>{o.verifyRecoveryEmail(recoveryEmail.value)}</Warning> : recoveryEmail.value : <Warning>{o.addRecoveryEmail}</Warning>,
    },
  ];
  return (
    <AccountGroup title={o.howTitle} lede={o.howLede}>
      <AccountRows label={o.howTitle}>
        {rows.map((row) => (
          <AccountRow key={row.page} href={path(row.page)} tile={<FlowIcon name={row.icon} />} title={row.title} detail={row.detail} />
        ))}
      </AccountRows>
    </AccountGroup>
  );
}

const Warning = ({ children }: { children: string }) => (
  <FlowTag tone="warning" icon="warning">
    {children}
  </FlowTag>
);

/** A family's line under its title: a computer's system, a phone's models. */
const familyDetail = (row: DeviceFamilyRow) => (row.kind === 'computer' ? [...new Set(row.devices.map((device) => device.os).filter(Boolean))].join(', ') : row.devices.map((device) => device.deviceName ?? m.unknownDevice).join(', '));

function Devices({ groups }: { groups: DeviceGroupsRead }) {
  const { path } = useSecurity();
  const families = deviceFamilies(groups.data ?? []);
  const deviceCount = (groups.data ?? []).reduce((sum, group) => sum + group.devices.length, 0);
  return (
    <AccountGroup title={o.devicesTitle} aside={o.devicesAside}>
      {groups.isError ? <PartFailed text={o.devicesFailed} onRetry={() => void groups.refetch()} /> : null}
      <AccountRows label={o.devicesTitle}>
        {families.map((row) => (
          <AccountRow
            key={row.family}
            href={path('devices')}
            tile={<FlowIcon name={deviceIconOf(row)} />}
            title={m.deviceKinds.sessions(row.sessionCount, row.kind, row.devices[0]?.os ?? null)}
            detail={familyDetail(row) || undefined}
            tags={row.needsCheck ? <FlowTag tone="warning">{m.checkThis}</FlowTag> : null}
            tagsBeside
          />
        ))}
        <AccountRow href={path('find')} tile={<FlowIcon name="target" />} title={o.findDevice} />
        <AccountRow href={path('devices')} title={o.manageDevices} tags={groups.data ? <CountTag count={deviceCount} label={o.manageDevices} /> : null} />
      </AccountRows>
    </AccountGroup>
  );
}

function LinkedApps({ apps }: { apps: LinkedAppsRead }) {
  const { linkedAppsPath } = useSecurity();
  const list = apps.data ?? [];
  return (
    <AccountGroup title={o.appsTitle} aside={o.appsAside}>
      {apps.isError ? <PartFailed text={o.appsFailed} onRetry={() => void apps.refetch()} /> : null}
      <AccountRows label={o.appsTitle}>
        {list.slice(0, APPS_SHOWN).map((app) => (
          <AccountRow key={app.clientId} href={`${linkedAppsPath}/${encodeURIComponent(app.clientId)}`} tile={<AppTile name={app.name} toneKey={app.clientId} size="row" />} title={app.name} />
        ))}
        <AccountRow href={linkedAppsPath} tile={<FlowIcon name="apps" />} title={o.seeApps} tags={apps.data ? <CountTag count={list.length} label={o.seeApps} /> : null} />
      </AccountRows>
    </AccountGroup>
  );
}
