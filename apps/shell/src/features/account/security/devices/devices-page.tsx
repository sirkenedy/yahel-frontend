import { useQuery } from '@tanstack/react-query';
import type { AccountDevice, DeviceGroup } from '@yahel/api-client';
import { AccountDeviceGroup, AccountDeviceLink, AccountEmpty, AccountExplain, AccountExplainer, AccountStatus, FlowTag } from '@yahel/ui';
import { useId, useState } from 'react';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { Loaded, SecurityScreen } from '../page';
import { deviceGroupsQuery } from '../queries';
import { deviceFamilies, deviceIconOf, devicesInOrder, lastActiveOf, placeOf } from '../security';
import { appsLine, appsOn, deviceNameOf, inactiveDays } from './devices';
import { devicesMessages as d } from './messages';

/** Your devices (board 34): where the account is signed in, by kind of device, each opening its own page. */
export function DevicesPage() {
  const { security, account, path } = useSecurity();
  const groups = useQuery(deviceGroupsQuery(security, account));
  return (
    <SecurityScreen title={d.title} back={path()} lede={d.lede}>
      <Loaded query={groups} failedTitle={d.loadFailedTitle}>
        {(data) => <DevicesByKind groups={data} />}
      </Loaded>
    </SecurityScreen>
  );
}

function DevicesByKind({ groups }: { groups: readonly DeviceGroup[] }) {
  const [explained, setExplained] = useState(false);
  const noteId = useId();
  const families = deviceFamilies(groups);
  if (!families.length) return <AccountEmpty icon="computer" title={d.emptyTitle}>{d.emptyLede}</AccountEmpty>;
  return (
    <>
      <AccountExplainer id={noteId} isOpen={explained}>
        {d.sessionExplained}
      </AccountExplainer>
      {families.map((family) => (
        <AccountDeviceGroup
          key={family.family}
          icon={deviceIconOf(family)}
          title={m.deviceKinds.sessions(family.sessionCount, family.kind, family.devices[0]?.os ?? null)}
          action={<AccountExplain label={d.whatIsASession} controls={noteId} isExpanded={explained} onToggle={() => setExplained(!explained)} />}
        >
          {devicesInOrder(family.devices).map((device) => (
            <DeviceLink key={device.clientId} device={device} />
          ))}
        </AccountDeviceGroup>
      ))}
    </>
  );
}

function DeviceLink({ device }: { device: AccountDevice }) {
  const { devicePath, locale } = useSecurity();
  const now = new Date();
  return (
    <AccountDeviceLink
      href={devicePath(device.clientId)}
      title={deviceNameOf(device)}
      lines={[placeOf(device, locale), device.current || !device.lastSeenAt ? null : lastActiveOf(device.lastSeenAt, now, locale), appsLine(appsOn(device))]}
      status={<DeviceStatus device={device} now={now} />}
    />
  );
}

/** This device, a new sign-in to check, or one gone quiet; nothing for the rest. */
export function DeviceStatus({ device, now }: { device: AccountDevice; now: Date }) {
  if (device.current)
    return (
      <AccountStatus tone="accent" icon="check-circle">
        {m.thisDevice}
      </AccountStatus>
    );
  if (device.needsCheck)
    return (
      <FlowTag tone="warning" icon="warning">
        {d.newSignIn}
      </FlowTag>
    );
  if (device.inactive)
    return (
      <AccountStatus tone="warning" icon="warning">
        {d.inactiveFor(inactiveDays(device.lastSeenAt, now))}
      </AccountStatus>
    );
  return null;
}
