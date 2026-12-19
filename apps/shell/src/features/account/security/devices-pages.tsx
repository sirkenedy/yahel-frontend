import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AccountDevice, ApiClient } from '@yahel/api-client';
import { AccountAlert, AccountCard, AccountChecks, AccountDialog, AccountEmpty, AccountFacts, AccountHero, AccountItem, AccountNote, AccountPage, AccountRow, AccountRows, FlowButton, FlowIcon, FlowLink, FlowTag } from '@yahel/ui';
import { useEffect, useState } from 'react';
import { say } from '../toasts';
import { capitalised, relativeDay } from '../linked-apps/linked-apps';
import { securityMessages as m } from './messages';
import { devicesQuery, securityKey } from './queries';
import { deviceIconOf, devicesInOrder, isNewDevice, placeOf } from './security';
import { LoadFailed, Loading } from './states';

const d = m.devices;
const nameOf = (device: AccountDevice) => device.deviceName ?? d.unknown;
const lastActiveOf = (device: AccountDevice, now: Date, locale: string | null) => (device.lastSeenAt ? relativeDay(device.lastSeenAt, now, locale) : null);

export interface DevicesPageProps {
  api: ApiClient;
  account: string;
  locale: string | null;
  backHref: string;
  deviceHref: (clientId: string) => string;
  pageTitle: (title: string) => string;
}

/** Your devices (board 34): where the account is signed in, newest first, and signing every other one out. */
export function DevicesPage({ api, account, locale, backHref, deviceHref, pageTitle }: DevicesPageProps) {
  const queryClient = useQueryClient();
  const devices = useQuery(devicesQuery(api, account));
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    document.title = pageTitle(d.title);
  }, [pageTitle]);
  const signOutOthers = useMutation({
    mutationFn: () => api.auth.revokeOtherSessions(),
    onSuccess: async ({ revokedCount }) => {
      await queryClient.invalidateQueries({ queryKey: securityKey(account) });
      setAsking(false);
      say(d.signedOutOthers(revokedCount));
    },
  });
  const now = new Date();
  const list = devicesInOrder(devices.data ?? []);
  return (
    <AccountPage title={d.title} lede={d.lede} back={{ href: backHref, label: m.back }}>
      {devices.data ? (
        list.length ? (
          <>
            <AccountRows label={d.title}>
              {list.map((device) => {
                const when = device.current ? d.thisDevice : lastActiveOf(device, now, locale);
                return (
                  <AccountRow
                    key={device.clientId}
                    href={deviceHref(device.clientId)}
                    tile={<FlowIcon name={deviceIconOf(device)} />}
                    title={nameOf(device)}
                    detail={[device.os, placeOf(device, locale), device.current ? when : when ? d.lastActive(when) : null].filter(Boolean).join(' · ')}
                    tags={device.current ? <FlowTag tone="success">{d.thisDevice}</FlowTag> : isNewDevice(device, now) ? <FlowTag tone="warning">{d.check}</FlowTag> : null}
                  />
                );
              })}
            </AccountRows>
            <AccountNote>{d.note}</AccountNote>
            {list.some((device) => !device.current) ? (
              <div className="ws-acct-actions" data-start>
                <FlowButton variant="destructive" icon="leave" onPress={() => (signOutOthers.reset(), setAsking(true))}>
                  {d.signOutOthers}
                </FlowButton>
              </div>
            ) : null}
          </>
        ) : (
          <AccountEmpty icon="dashboard" title={d.emptyTitle}>
            {d.emptyLede}
          </AccountEmpty>
        )
      ) : devices.isPending ? (
        <Loading />
      ) : (
        <LoadFailed title={d.loadFailedTitle} onRetry={() => void devices.refetch()} />
      )}
      <AccountDialog
        isOpen={asking}
        onClose={() => setAsking(false)}
        title={d.signOutOthersTitle}
        closeLabel={m.close}
        cancelLabel={m.cancel}
        confirmLabel={d.signOutOthers}
        pendingLabel={d.signingOut}
        isPending={signOutOthers.isPending}
        error={signOutOthers.isError ? m.failed : null}
        retryLabel={m.tryAgain}
        onConfirm={() => signOutOthers.mutate()}
      >
        {d.signOutOthersText}
      </AccountDialog>
    </AccountPage>
  );
}

export interface DevicePageProps {
  api: ApiClient;
  account: string;
  locale: string | null;
  clientId: string;
  listHref: string;
  /** Once the device is signed out: back to the list, or on to the password after "No, secure my account". */
  toList: () => void;
  toPassword: () => void;
  pageTitle: (title: string) => string;
}

// "Yes, it was me", by account and device, for this page session only: the backend has nowhere to keep it yet.
const recognised = new Set<string>();

/** One device (boards 35 and 36): "Was this you?", what is known of it, and signing it out. */
export function DevicePage({ api, account, locale, clientId, listHref, toList, toPassword, pageTitle }: DevicePageProps) {
  const queryClient = useQueryClient();
  const devices = useQuery(devicesQuery(api, account));
  const device = devices.data?.find((one) => one.clientId === clientId);
  const [asking, setAsking] = useState<'sign-out' | 'secure' | null>(null);
  const [checked, setChecked] = useState(() => recognised.has(`${account} ${clientId}`));
  const [refocus, setRefocus] = useState(0);
  useEffect(() => {
    if (device) document.title = pageTitle(nameOf(device));
  }, [device, pageTitle]);
  const signOut = useMutation({
    mutationFn: () => api.auth.devices.remove(clientId),
    onSuccess: async () => {
      const name = device ? nameOf(device) : d.unknown;
      const securing = asking === 'secure';
      await queryClient.invalidateQueries({ queryKey: securityKey(account) });
      setAsking(null);
      if (securing) {
        say(m.device.secured(name));
        toPassword();
      } else {
        say(m.device.signedOut(name));
        toList();
      }
    },
  });
  if (!device) {
    return (
      <AccountPage title={d.title} back={{ href: listHref, label: m.back }}>
        {devices.data ? (
          <AccountEmpty
            icon="dashboard"
            title={d.notFoundTitle}
            action={
              <FlowLink href={listHref} variant="quiet">
                {d.backToList}
              </FlowLink>
            }
          >
            {d.notFoundLede}
          </AccountEmpty>
        ) : devices.isPending ? (
          <Loading />
        ) : (
          <LoadFailed title={d.loadFailedTitle} onRetry={() => void devices.refetch()} />
        )}
      </AccountPage>
    );
  }
  const now = new Date();
  const name = nameOf(device);
  const place = placeOf(device, locale);
  const lastActive = lastActiveOf(device, now, locale);
  const open = (which: 'sign-out' | 'secure') => {
    signOut.reset();
    setAsking(which);
  };
  return (
    <AccountPage title={name} back={{ href: listHref, label: m.back }} focusKey={refocus}>
      {isNewDevice(device, now) && !checked ? (
        <AccountAlert
          title={m.device.wasThisYou}
          actions={
            <>
              <FlowButton variant="quiet" onPress={() => open('secure')}>
                {m.device.no}
              </FlowButton>
              <FlowButton
                variant="primary"
                onPress={() => {
                  recognised.add(`${account} ${clientId}`);
                  setChecked(true);
                  setRefocus((count) => count + 1);
                  say(m.device.thanks);
                }}
              >
                {m.device.yes}
              </FlowButton>
            </>
          }
        >
          {m.device.someone(device.os ?? m.device.unknown, place ?? m.device.unknown, lastActive ?? m.device.unknown)}
        </AccountAlert>
      ) : null}
      <AccountCard>
        <div className="ws-acct-device">
          <AccountHero icon={deviceIconOf(device)} />
          <span>
            <b>{name}</b>
            {device.os ? <span className="ws-acct-note">{device.os}</span> : null}
          </span>
          {device.current ? <FlowTag tone="success">{d.thisDevice}</FlowTag> : null}
        </div>
        <AccountFacts
          items={[
            { term: m.device.lastActive, value: device.current ? d.thisDevice : lastActive ? capitalised(lastActive, locale) : m.device.unknown },
            { term: m.device.location, value: place ?? m.device.unknown },
          ]}
        />
        <p className="ws-acct-note">{m.device.approximate}</p>
      </AccountCard>
      <AccountCard>
        <AccountItem
          title={m.device.signOut}
          detail={device.current ? m.device.current : m.device.signOutNote}
          action={
            device.current ? null : (
              <FlowButton variant="destructive" icon="leave" onPress={() => open('sign-out')}>
                {m.device.signOut}
              </FlowButton>
            )
          }
        />
      </AccountCard>
      <AccountDialog
        isOpen={asking !== null}
        onClose={() => setAsking(null)}
        tone={asking === 'secure' ? 'primary' : 'danger'}
        title={asking === 'secure' ? m.device.secureTitle : m.device.signOutTitle(name)}
        closeLabel={m.close}
        cancelLabel={m.cancel}
        confirmLabel={asking === 'secure' ? m.device.secureConfirm : m.device.signOut}
        pendingLabel={m.device.signingOut}
        isPending={signOut.isPending}
        error={signOut.isError ? m.failed : null}
        retryLabel={m.tryAgain}
        onConfirm={() => signOut.mutate()}
      >
        {asking === 'secure' ? <AccountChecks items={m.device.securePoints(name)} /> : m.device.signOutText}
      </AccountDialog>
    </AccountPage>
  );
}
