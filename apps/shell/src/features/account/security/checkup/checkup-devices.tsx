import type { AccountDevice } from '@yahel/api-client';
import { AccountExplain, AccountExplainer, AccountItem, AccountStatus, AccountTiles, FlowButton, FlowLink, FlowNotice, FlowTag } from '@yahel/ui';
import { useId, useState } from 'react';
import { say } from '../../toasts';
import { useSecurity } from '../context';
import { SignOutDeviceDialog, useRecogniseDevice, useSignOutDevice } from '../devices/device-changes';
import { deviceNameOf } from '../devices/devices';
import { devicesMessages } from '../devices/messages';
import { SecureAccountDialog, useSecureAccount } from '../events/secure-account';
import { securityMessages as m } from '../messages';
import { deviceIconOf, devicesInOrder, lastActiveOf, placeOf } from '../security';
import { checkupMessages as c } from './messages';

/**
 * The checkup's devices (board 75): each with where and when it was last used; a new sign-in asks "Yes" or "No, sign
 * out" (which secures the account, as from the device's own page), and the others can be signed out.
 */
export function CheckupDevices({ devices }: { devices: readonly AccountDevice[] }) {
  const { path, locale } = useSecurity();
  const [explained, setExplained] = useState(false);
  const [dialog, setDialog] = useState<{ device: AccountDevice; ask: 'sign-out' | 'secure' } | null>(null);
  const noteId = useId();
  const nameOf = (clientId: string) => deviceNameOf(devices.find((device) => device.clientId === clientId) ?? { deviceName: null });
  const signOut = useSignOutDevice(nameOf, () => setDialog(null));
  const secure = useSecureAccount('device', (clientId) => ({ kind: 'device', name: nameOf(clientId) }));
  const recognise = useRecogniseDevice((device) => say(devicesMessages.device.rememberedName(deviceNameOf(device))));
  const open = (device: AccountDevice, ask: 'sign-out' | 'secure') => {
    signOut.reset();
    secure.reset();
    setDialog({ device, ask });
  };
  const now = new Date();
  const failure = recognise.failure ?? (dialog ? null : (signOut.failure ?? secure.failure));
  return (
    <>
      <p>
        {c.devices.signedIn} <AccountExplain label={c.devices.whatIsASession} controls={noteId} isExpanded={explained} onToggle={() => setExplained(!explained)} />
      </p>
      <AccountExplainer id={noteId} isOpen={explained}>
        {c.devices.sessionExplained}
      </AccountExplainer>
      {failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
      <AccountTiles label={c.devices.title}>
        {devicesInOrder(devices).map((device) => {
          const name = deviceNameOf(device);
          const where = [device.os, placeOf(device, locale), !device.current && device.lastSeenAt ? c.devices.lastActive(lastActiveOf(device.lastSeenAt, now, locale)) : null].filter(Boolean).join(' · ');
          return (
            <AccountItem
              key={device.clientId}
              icon={deviceIconOf(device)}
              title={name}
              detail={
                <>
                  {where}
                  {device.current ? (
                    <AccountStatus tone="accent" icon="check-circle">
                      {m.thisDevice}
                    </AccountStatus>
                  ) : device.needsCheck ? (
                    <FlowTag tone="warning" icon="warning">
                      {devicesMessages.newSignIn}
                    </FlowTag>
                  ) : null}
                </>
              }
              action={
                device.current ? null : device.needsCheck ? (
                  <span className="ws-acct-inline">
                    <FlowButton variant="quiet" size="small" isPending={recognise.isPending && recognise.variables?.clientId === device.clientId} onPress={() => !recognise.isPending && recognise.mutate(device)}>
                      {c.devices.yes}
                    </FlowButton>
                    <FlowButton variant="destructive" size="small" onPress={() => open(device, 'secure')}>
                      {c.devices.noSignOut}
                    </FlowButton>
                  </span>
                ) : (
                  <FlowButton variant="link" size="small" onPress={() => open(device, 'sign-out')}>
                    {c.devices.signOut}
                  </FlowButton>
                )
              }
            />
          );
        })}
      </AccountTiles>
      <FlowLink href={path('devices')} arrow>
        {c.devices.manageAll}
      </FlowLink>
      <SignOutDeviceDialog
        device={dialog?.ask === 'sign-out' ? dialog.device : null}
        onClose={() => setDialog(null)}
        isPending={signOut.isPending}
        error={signOut.failure}
        onConfirm={() => dialog && signOut.send(dialog.device.clientId)}
      />
      <SecureAccountDialog
        isOpen={dialog?.ask === 'secure'}
        onClose={() => setDialog(null)}
        subject={{ kind: 'device', name: dialog ? deviceNameOf(dialog.device) : '' }}
        passwordless={secure.passwordless}
        isPending={secure.isPending}
        error={secure.failure}
        onConfirm={() => dialog && secure.send(dialog.device.clientId)}
      />
    </>
  );
}
