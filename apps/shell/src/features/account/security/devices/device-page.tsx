import { useQuery } from '@tanstack/react-query';
import type { AccountDevice } from '@yahel/api-client';
import { AccountAlert, AccountCard, AccountDeviceSummary, AccountEmpty, AccountExplain, AccountExplainer, AccountNote, AccountStatus, AppTile, FlowButton, FlowLink, FlowNotice } from '@yahel/ui';
import { useNavigate } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { dayOf } from '../../linked-apps/linked-apps';
import { say } from '../../toasts';
import { useSecurity } from '../context';
import { SecureAccountDialog, useSecureAccount } from '../events/secure-account';
import { securityMessages as m } from '../messages';
import { SecurityScreen } from '../page';
import { deviceGroupsQuery } from '../queries';
import { deviceIconOf, lastActiveOf, placeName, placeOf } from '../security';
import { Loading, LoadFailed } from '../states';
import { SignOutDeviceDialog, useRecogniseDevice, useSignOutDevice } from './device-changes';
import { appsOn, deviceNameOf, isPhone, modelOf, momentOf } from './devices';
import { devicesMessages as d } from './messages';

/** The devices the page has read, by client id: what names a device once a change for it settles. */
const useDevices = () => {
  const { security, account } = useSecurity();
  const groups = useQuery(deviceGroupsQuery(security, account));
  const devices = groups.data?.flatMap((group) => group.devices) ?? [];
  return { groups, devices, nameOf: (clientId: string) => deviceNameOf(devices.find((device) => device.clientId === clientId) ?? { deviceName: null }) };
};

/** One device (boards 35 to 37): "Was this you?" for a new sign-in, what is known of it, and signing it out. */
export function DevicePage({ clientId }: { clientId: string }) {
  const { path } = useSecurity();
  const { groups, devices } = useDevices();
  const device = devices.find((one) => one.clientId === clientId);
  if (device) return <Device device={device} />;
  return (
    <SecurityScreen title={d.title} back={path('devices')}>
      {groups.data ? (
        <AccountEmpty icon="computer" title={d.device.notFoundTitle} action={<FlowLink href={path('devices')} variant="quiet">{d.device.backToList}</FlowLink>}>
          {d.device.notFoundLede}
        </AccountEmpty>
      ) : groups.isPending ? (
        <Loading />
      ) : (
        <LoadFailed title={d.loadFailedTitle} onRetry={() => void groups.refetch()} />
      )}
    </SecurityScreen>
  );
}

function Device({ device }: { device: AccountDevice }) {
  const { path, locale } = useSecurity();
  const navigate = useNavigate();
  const { nameOf } = useDevices();
  const [dialog, setDialog] = useState<'sign-out' | 'secure' | null>(null);
  const [refocus, setRefocus] = useState(0);
  const name = deviceNameOf(device);
  const signOut = useSignOutDevice(nameOf, () => void navigate({ href: path('devices'), replace: true }));
  const secure = useSecureAccount('device', (clientId) => ({ kind: 'device', name: nameOf(clientId) }));
  const recognise = useRecogniseDevice(() => {
    say(d.device.remembered);
    setRefocus((count) => count + 1);
  });
  const open = (which: 'sign-out' | 'secure') => {
    signOut.reset();
    secure.reset();
    setDialog(which);
  };
  const now = new Date();
  return (
    <SecurityScreen title={name} back={path('devices')} focusKey={refocus}>
      {device.needsCheck ? (
        <AccountAlert
          title={d.device.wasThisYou}
          actions={
            <>
              <FlowButton variant="quiet" onPress={() => open('secure')}>
                {d.device.no}
              </FlowButton>
              <FlowButton variant="primary" isPending={recognise.isPending} onPress={() => !recognise.isPending && recognise.mutate(device)}>
                {d.device.yes}
              </FlowButton>
            </>
          }
        >
          {d.device.someone(device.os, placeOf(device, locale), dayOf(device.firstSeenAt ?? device.lastSeenAt ?? now.toISOString(), locale, now))}
        </AccountAlert>
      ) : null}
      {recognise.failure ? <FlowNotice tone="danger">{recognise.failure}</FlowNotice> : null}
      {!dialog && (signOut.failure ?? secure.failure) ? <FlowNotice tone="danger">{signOut.failure ?? secure.failure}</FlowNotice> : null}
      <AccountCard>
        <AccountDeviceSummary
          icon={deviceIconOf(device)}
          size="large"
          lines={[placeOf(device, locale), device.current ? d.device.now : device.lastSeenAt ? lastActiveOf(device.lastSeenAt, now, locale) : null, device.firstSeenAt ? d.device.firstSignIn(dayOf(device.firstSeenAt, locale)) : null].filter(Boolean)}
        >
          {device.current ? (
            <AccountStatus tone="accent" icon="check-circle">
              {m.thisDevice}
            </AccountStatus>
          ) : null}
        </AccountDeviceSummary>
        <DeviceActions device={device} onSignOut={() => open('sign-out')} onNotMe={() => open('secure')} />
        <hr className="ws-acct-divider" />
        <RecentActivity device={device} />
        <hr className="ws-acct-divider" />
        <AppsOnDevice device={device} />
      </AccountCard>
      <SignOutDeviceDialog
        device={dialog === 'sign-out' ? device : null}
        onClose={() => setDialog(null)}
        isPending={signOut.isPending}
        error={signOut.failure}
        onConfirm={() => signOut.send(device.clientId)}
      />
      <SecureAccountDialog
        isOpen={dialog === 'secure'}
        onClose={() => setDialog(null)}
        subject={{ kind: 'device', name }}
        passwordless={secure.passwordless}
        isPending={secure.isPending}
        error={secure.failure}
        onConfirm={() => secure.send(device.clientId)}
      />
    </SecurityScreen>
  );
}

function DeviceActions({ device, onSignOut, onNotMe }: { device: AccountDevice; onSignOut: () => void; onNotMe: () => void }) {
  const { path } = useSecurity();
  const find = isPhone(device) ? (
    <FlowLink href={`${path('find')}/${encodeURIComponent(device.clientId)}`} variant="quiet" size="small" icon="target">
      {d.device.findDevice}
    </FlowLink>
  ) : null;
  if (device.current)
    return (
      <>
        {find}
        <p className="ws-acct-note">{d.device.current}</p>
      </>
    );
  return (
    <div className="ws-acct-actions" data-start>
      <FlowButton variant="quiet" size="small" icon="sign-out" onPress={onSignOut}>
        {d.device.signOut}
      </FlowButton>
      {find}
      <FlowButton variant="quiet" size="small" icon="help" onPress={onNotMe}>
        {d.device.notRecognised}
      </FlowButton>
    </div>
  );
}

/** The device's newest security events, each opening its page; with none, where and when it was last used. */
function RecentActivity({ device }: { device: AccountDevice }) {
  const { eventPath, locale } = useSecurity();
  const [explained, setExplained] = useState(false);
  const noteId = useId();
  const now = new Date();
  const place = placeOf(device, locale) ?? d.device.unknown;
  return (
    <>
      <h2 className="ws-acct-label">{d.device.recentActivity}</h2>
      <ul className="ws-acct-recent">
        {device.recentEvents.length ? (
          device.recentEvents.map((event) => (
            <li key={event.id}>
              <FlowLink href={eventPath(event.id)}>{placeName(event.location, locale) ?? place}</FlowLink>
              <span>{momentOf(event.createdAt, now, locale)}</span>
            </li>
          ))
        ) : (
          <li>
            <span>{place}</span>
            <span>{device.current ? d.device.now : device.lastSeenAt ? momentOf(device.lastSeenAt, now, locale) : null}</span>
          </li>
        )}
      </ul>
      <AccountExplain label={d.device.howWorkedOut} controls={noteId} isExpanded={explained} onToggle={() => setExplained(!explained)} />
      <AccountExplainer id={noteId} isOpen={explained}>
        {d.device.workedOut}
      </AccountExplainer>
    </>
  );
}

function AppsOnDevice({ device }: { device: AccountDevice }) {
  const apps = appsOn(device);
  return (
    <>
      <h2 className="ws-acct-label">{d.device.appsTitle}</h2>
      {apps.length ? (
        <ul className="ws-acct-apps">
          {apps.map((app) => (
            <li key={app}>
              <AppTile name={app} toneKey={app} size="row" />
              {app}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="ws-acct-note">{d.device.appsNote}</p>
      <AccountNote>{d.device.model(modelOf(device))}</AccountNote>
    </>
  );
}
