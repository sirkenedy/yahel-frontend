import { useQuery } from '@tanstack/react-query';
import type { ApiClient, SecurityContact } from '@yahel/api-client';
import { AccountGroup, AccountPage, AccountRow, AccountRows, FlowButton, FlowIcon, FlowLink, FlowNotice, FlowTag } from '@yahel/ui';
import { useEffect } from 'react';
import { dayOf } from '../linked-apps/linked-apps';
import { linkedAppsQuery } from '../linked-apps/queries';
import { securityMessages as m } from './messages';
import { devicesQuery, summaryQuery } from './queries';
import { deviceIconOf, devicesInOrder, devicePath, placeOf, securityPath } from './security';
import { LoadFailed, Loading } from './states';

export interface SecurityPageProps {
  api: ApiClient;
  /** The account the page is for, in the cache's keys. */
  account: string;
  slot: string;
  locale: string | null;
  pageTitle: (title: string) => string;
}

/** How many devices the overview lists before "Manage all devices". */
const DEVICES_SHOWN = 3;

/** Security and sign-in (board 19): how the account signs in, its devices and its linked apps. */
export function SecurityPage({ api, account, slot, locale, pageTitle }: SecurityPageProps) {
  const summary = useQuery(summaryQuery(api, account));
  useEffect(() => {
    document.title = pageTitle(m.title);
  }, [pageTitle]);
  return (
    <AccountPage title={m.title}>
      {summary.data ? <Overview api={api} account={account} slot={slot} locale={locale} /> : summary.isPending ? <Loading /> : <LoadFailed onRetry={() => void summary.refetch()} />}
    </AccountPage>
  );
}

/** A read of the overview that failed: what happened, and a way to try again. */
function ReadFailed({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <FlowNotice
      tone="danger"
      actions={
        <FlowButton variant="quiet" size="small" onPress={onRetry}>
          {m.tryAgain}
        </FlowButton>
      }
    >
      {text}
    </FlowNotice>
  );
}

const contactDetail = (contact: SecurityContact, locale: string | null, add: string) => {
  if (contact.pending?.value && contact.pending.usableAt) return m.overview.pendingUntil(contact.pending.value, dayOf(contact.pending.usableAt, locale, new Date()));
  if (contact.set && contact.value) return contact.value;
  return (
    <FlowTag tone="warning" icon="warning">
      {add}
    </FlowTag>
  );
};

function Overview({ api, account, slot, locale }: Omit<SecurityPageProps, 'pageTitle'>) {
  const { password, twoStep, passkeys, recoveryEmail, recoveryPhone } = useQuery(summaryQuery(api, account)).data!;
  const devices = useQuery(devicesQuery(api, account));
  const apps = useQuery(linkedAppsQuery(api, account));
  const shown = devicesInOrder(devices.data ?? []).slice(0, DEVICES_SHOWN);
  const hasApp = twoStep.methods.includes('totp');
  const o = m.overview;
  return (
    <>
      <AccountGroup title={o.howTitle} lede={o.howLede}>
        <AccountRows label={o.howTitle}>
          <AccountRow
            href={securityPath(slot, 'two-step')}
            tile={<FlowIcon name="shield" />}
            title={o.twoStep}
            detail={twoStep.on ? <FlowTag tone="success">{o.twoStepOn}</FlowTag> : <FlowTag tone="neutral">{o.twoStepOff}</FlowTag>}
          />
          <AccountRow href={securityPath(slot, 'password')} tile={<FlowIcon name="key" />} title={o.password} detail={password.set ? (password.changedAt ? o.lastChanged(dayOf(password.changedAt, locale, new Date())) : undefined) : o.noPassword} />
          <AccountRow href={securityPath(slot, 'passkeys')} tile={<FlowIcon name="passkey" />} title={o.passkeys} detail={passkeys.count ? o.passkeysCount(passkeys.count) : o.passkeysNone} />
          <AccountRow href={securityPath(slot, 'recovery-phone')} tile={<FlowIcon name="phone" />} title={o.recoveryPhone} detail={contactDetail(recoveryPhone, locale, o.addPhone)} />
          <AccountRow href={securityPath(slot, 'recovery-email')} tile={<FlowIcon name="mail" />} title={o.recoveryEmail} detail={contactDetail(recoveryEmail, locale, o.addEmail)} />
        </AccountRows>
        {passkeys.count === 0 || !hasApp ? (
          <div className="ws-acct-section">
            <span className="ws-acct-note">{o.moreWays}</span>
            <div className="ws-acct-chips">
              {passkeys.count === 0 ? (
                <FlowLink href={securityPath(slot, 'passkeys')} variant="quiet" size="small" icon="plus">
                  {o.addPasskeys}
                </FlowLink>
              ) : null}
              {hasApp ? null : (
                <FlowLink href={securityPath(slot, 'two-step')} variant="quiet" size="small" icon="plus">
                  {o.addApp}
                </FlowLink>
              )}
            </div>
          </div>
        ) : null}
      </AccountGroup>
      <AccountGroup title={o.devicesTitle} aside={o.devicesAside}>
        {devices.isError ? <ReadFailed text={o.devicesFailed} onRetry={() => void devices.refetch()} /> : null}
        <AccountRows label={o.devicesTitle}>
          {shown.map((device) => (
            <AccountRow
              key={device.clientId}
              href={devicePath(slot, device.clientId)}
              tile={<FlowIcon name={deviceIconOf(device)} />}
              title={device.deviceName ?? m.devices.unknown}
              detail={[device.os, placeOf(device, locale)].filter(Boolean).join(' · ') || undefined}
              tags={device.current ? <FlowTag tone="success">{o.thisDevice}</FlowTag> : null}
            />
          ))}
          <AccountRow href={securityPath(slot, 'devices')} title={o.manageDevices} tags={devices.data ? <FlowTag tone="neutral">{String(devices.data.length)}</FlowTag> : null} />
        </AccountRows>
      </AccountGroup>
      <AccountGroup title={o.appsTitle} aside={o.appsAside}>
        {apps.isError ? <ReadFailed text={o.appsFailed} onRetry={() => void apps.refetch()} /> : null}
        <AccountRows label={o.appsTitle}>
          <AccountRow href={`/u/${slot}/linked-apps`} tile={<FlowIcon name="apps" />} title={o.seeApps} detail={apps.data ? o.appsCount(apps.data.length) : undefined} />
        </AccountRows>
      </AccountGroup>
    </>
  );
}
