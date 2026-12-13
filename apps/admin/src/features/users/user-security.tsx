import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { MemberDevice, MemberPasskey, WorkspaceMemberDetails } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { ConsoleCard, ConsoleColumns, ConsoleFacts, FlowButton, FlowIcon, FlowLink, FlowNotice, FlowSwitch, StatusTag } from '@yahel/ui';
import type { FlowButtonProps, FlowIconName } from '@yahel/ui';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { securityMessages as m } from './messages';
import { shortDayOf, whenOf } from './people';
import { devicesQuery, domainsQuery, passkeysQuery, securityQuery } from './queries';
import { BackupCodesDialog, keyName, RecoveryPanel, RemovePasskeyDialog } from './security-dialogs';
import type { useMemberChange } from './user-actions';

export interface UserSecurityProps {
  session: AdminSession;
  tenantId: string;
  memberId: string;
  name: string;
  organisation: string;
  slot: string;
  member: WorkspaceMemberDetails;
  /** Why the password, sign-ins, keys, recovery and codes can't be changed for this person (yourself, the owner), or `null`. */
  guard: string | null;
  /** Why the password can't be reset (also someone who hasn't signed in yet), or `null`. */
  resetGuard: string | null;
  run: ReturnType<typeof useMemberChange>;
  onReset: () => void;
  onSignOut: () => void;
}

/** A row of a card as the board draws it: what it is on the left, its one control on the right. */
function Row({ title, body, small, line, children }: { title: string; body: string; small?: boolean; line?: boolean; children: ReactNode }) {
  return (
    <div className={line ? 'user-row user-row--line' : 'user-row'}>
      <span className="user-row__text">
        <span className="user-row__title">{title}</span>
        <span className="user-row__body" data-small={small || undefined}>
          {body}
        </span>
      </span>
      {children}
    </div>
  );
}

/** A button that may be off for a reason the board doesn't show: the reason is read out rather than shown. */
export function ReasonButton({ reason, children, isDisabled, ...props }: FlowButtonProps & { reason: string | null }) {
  const id = useId();
  return (
    <>
      <FlowButton {...props} isDisabled={!!reason || isDisabled} aria-describedby={reason ? id : undefined}>
        {children}
      </FlowButton>
      {reason ? (
        <span id={id} className="ws-console-hidden">
          {reason}
        </span>
      ) : null}
    </>
  );
}

/** One key or device: a tile, what it is, a line about it, and at most one action. */
function Item({ icon, title, line, children }: { icon: FlowIconName; title: string; line: string; children?: ReactNode }) {
  return (
    <li className="user-item">
      <span className="user-item__tile" aria-hidden="true">
        <FlowIcon name={icon} />
      </span>
      <span className="user-item__text">
        <span className="user-item__title">{title}</span>
        <span className="user-item__line">{line}</span>
      </span>
      {children}
    </li>
  );
}

/** Seen this recently with a live session, a device reads "Active now". */
const ACTIVE_WINDOW = 5 * 60_000;
const seenOf = (device: MemberDevice) => (device.signedIn && device.lastSeenAt && Date.now() - new Date(device.lastSeenAt).getTime() < ACTIVE_WINDOW ? m.activeNow : whenOf(device.lastSeenAt));

const placeOf = (device: MemberDevice) => {
  const { city, country } = device.location ?? { city: null, country: null };
  if (city) return city;
  if (!country) return null;
  try {
    return new Intl.DisplayNames(undefined, { type: 'region' }).of(country) ?? country;
  } catch {
    return country;
  }
};

/** "Show more" under a list that has another page. */
function More({ query }: { query: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown } }) {
  if (!query.hasNextPage) return null;
  return (
    <div className="user-actions">
      <FlowButton variant="quiet" size="small" onPress={() => void query.fetchNextPage()} isPending={query.isFetchingNextPage} pendingLabel={m.loading}>
        {m.showMore}
      </FlowButton>
    </div>
  );
}

type Open = { kind: 'remove'; passkey: MemberPasskey } | { kind: 'codes' } | { kind: 'recovery' } | null;

/**
 * The Security tab as designed. The password's age, the 2-step state with backup codes, passkeys, recovery details and
 * devices come from the person's security endpoints, for accounts the organisation owns; the extra sign-in check and
 * connected apps have no endpoint yet, so their actions are off.
 */
export function UserSecurity({ session, tenantId, memberId, name, organisation, slot, member, guard, resetGuard, run, onReset, onSignOut }: UserSecurityProps) {
  const [open, setOpen] = useState<Open>(null);
  const askId = useId();
  const signOutId = useId();
  const close = () => setOpen(null);
  // A guest's sign-in methods are theirs: the organisation doesn't read them.
  const managed = member.type !== 'guest';
  const security = useQuery({ ...securityQuery(session, tenantId, memberId), enabled: managed });
  const passkeys = useInfiniteQuery({ ...passkeysQuery(session, tenantId, memberId), enabled: managed });
  const devices = useInfiniteQuery({ ...devicesQuery(session, tenantId, memberId), enabled: managed });
  const queryClient = useQueryClient();
  const Name = name.charAt(0).toUpperCase() + name.slice(1);
  const notManaged = !managed || [security.error, passkeys.error, devices.error].some((error) => isApiError(error) && error.code === 'MEMBER_NOT_MANAGED');
  const failed = !notManaged && (security.isError || passkeys.isError || devices.isError);
  const data = security.data;
  const loading = managed && security.isPending;
  const unknown = notManaged ? m.notManagedShort : loading ? m.loading : failed ? m.notLoaded : null;

  const changedAt = data ? data.password.lastChangedAt : member.security.passwordChangedAt;
  const changed = whenOf(changedAt);
  const asking = run.isPending && run.variables?.kind === 'askNew' ? run.variables.on : member.security.requirePasswordChange;
  const twoStep = data?.twoStep ?? { ...member.twoStep, backupCodesRemaining: 0 };
  const methodList = twoStep.methods ?? [];
  const methods = methodList.map((method) => m.methods[method]).join(' · ');
  const hasApp = methodList.includes('totp');
  const keys = passkeys.data?.pages.flatMap((page) => page.items) ?? [];
  const deviceList = devices.data?.pages.flatMap((page) => page.items) ?? [];
  const keyCount = data?.counts.passkeys ?? passkeys.data?.pages[0]?.meta.total ?? 0;
  const deviceCount = data?.counts.devices ?? devices.data?.pages[0]?.meta.total ?? 0;
  const changeGuard = guard ?? (notManaged ? m.notManaged(Name, member.type === 'guest' && member.person?.accountType === 'guest') : loading ? m.loading : failed ? m.failed : null);
  const backupGuard = changeGuard ?? (hasApp ? null : m.backupNeedsApp(Name));
  const retry = () => {
    void security.refetch();
    void passkeys.refetch();
    void devices.refetch();
  };
  // The organisation's verified domains, fetched once when a recovery email is checked; the server checks again anyway.
  const verifiedDomains = async () => (await queryClient.ensureQueryData(domainsQuery(session, tenantId))).filter((domain) => domain.status === 'verified').map((domain) => domain.domain.toLowerCase());
  const onlyKeyLeft = !hasApp && keyCount <= 1;
  const phone = data?.recovery.phone;

  return (
    <div className="user-tab">
      {notManaged ? <FlowNotice tone="info">{m.notManaged(Name, member.type === 'guest' && member.person?.accountType === 'guest')}</FlowNotice> : null}
      {failed ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={retry}>{m.tryAgain}</FlowButton>}>
          {m.failed}
        </FlowNotice>
      ) : null}
      <ConsoleColumns
        start={
          <>
            <ConsoleCard title={m.password} subtitle={changed ? m.lastChanged(changed) : loading ? m.loading : m.neverChanged} icon="key">
              <Row title={m.resetTitle} body={m.resetBody}>
                <ReasonButton variant="quiet" onPress={onReset} reason={resetGuard}>
                  {m.reset}
                </ReasonButton>
              </Row>
              <Row title={m.askNew} body={asking ? m.askOn : m.askOff} small line>
                <FlowSwitch label={m.askNew} isSelected={asking} onChange={(on) => run.mutate({ kind: 'askNew', on })} isDisabled={!!guard || run.isPending} describedBy={guard ? askId : undefined} />
                {guard ? (
                  <span id={askId} className="ws-console-hidden">
                    {guard}
                  </span>
                ) : null}
              </Row>
            </ConsoleCard>
            <ConsoleCard title={m.twoStep} subtitle={twoStep.required ? m.required(organisation) : m.notRequired(organisation)} icon="shield-outline">
              <div className="user-twostep">
                <StatusTag tone={twoStep.enrolled ? 'success' : 'warning'}>{twoStep.enrolled ? m.on : m.off}</StatusTag>
                {twoStep.enrolled && methods ? <span className="user-range">{methods}</span> : null}
                <FlowLink href={`/u/${slot}/later/twoStep`} variant="link">
                  {m.twoStepRule}
                </FlowLink>
              </div>
              <Row title={m.backup} body={data && hasApp ? `${m.backupBody(name)} ${m.backupLeft(twoStep.backupCodesRemaining)}` : m.backupBody(name)}>
                <ReasonButton variant="quiet" onPress={() => setOpen({ kind: 'codes' })} reason={backupGuard}>
                  {m.getBackup}
                </ReasonButton>
              </Row>
            </ConsoleCard>
            <ConsoleCard title={m.keys} subtitle={unknown ?? (keyCount ? m.keyCount(keyCount) : m.noKeys)} icon="lock">
              {keys.length ? (
                <ul className="user-items">
                  {keys.map((key) => (
                    <Item key={key._id} icon="lock" title={keyName(key)} line={m.keyAdded(shortDayOf(key.createdAt) ?? '')}>
                      <ReasonButton variant="link" aria-label={m.removeKey(keyName(key))} onPress={() => setOpen({ kind: 'remove', passkey: key })} reason={changeGuard}>
                        {m.remove}
                      </ReasonButton>
                    </Item>
                  ))}
                </ul>
              ) : null}
              <More query={passkeys} />
            </ConsoleCard>
            <ConsoleCard
              title={m.recovery}
              subtitle={m.recoveryBody}
              icon="history"
              action={
                <ReasonButton variant="link" aria-label={m.editRecovery} onPress={() => setOpen({ kind: 'recovery' })} reason={changeGuard}>
                  {m.edit}
                </ReasonButton>
              }
            >
              <ConsoleFacts
                facts={[
                  { label: m.recoveryEmail, value: data ? (data.recovery.email ?? m.notAdded) : (unknown ?? m.notAdded), empty: !data?.recovery.email },
                  {
                    label: m.recoveryPhone,
                    value: phone ? (
                      <span className="user-fact">
                        <span>{phone}</span>
                        {data?.recovery.phoneVerified ? null : <span className="user-range">{m.unconfirmed}</span>}
                      </span>
                    ) : data ? (
                      m.notAdded
                    ) : (
                      (unknown ?? m.notAdded)
                    ),
                    empty: !phone,
                  },
                ]}
              />
            </ConsoleCard>
          </>
        }
        end={
          <>
            <ConsoleCard title={m.extra} subtitle={m.extraBody} icon="shield-outline">
              <Row title={m.skip(name)} body={m.skipBody}>
                <ReasonButton variant="quiet" reason={m.allowWhy}>
                  {m.allow}
                </ReasonButton>
              </Row>
            </ConsoleCard>
            <ConsoleCard title={m.devices} subtitle={unknown ?? (deviceCount ? m.deviceCount(deviceCount) : m.noDevices)} icon="phone">
              {deviceList.length ? (
                <ul className="user-items">
                  {deviceList.map((device) => (
                    <Item key={device._id} icon="phone" title={device.name?.trim() || m.unnamedDevice} line={m.deviceLine(placeOf(device), seenOf(device), device.signedIn)} />
                  ))}
                </ul>
              ) : null}
              <More query={devices} />
              <div className="user-actions">
                <FlowButton variant="quiet" icon="sign-out" onPress={onSignOut} isDisabled={!!guard || run.isPending} aria-describedby={guard ? signOutId : undefined}>
                  {m.signOut}
                </FlowButton>
                {guard ? (
                  <span id={signOutId} className="ws-console-hidden">
                    {guard}
                  </span>
                ) : null}
              </div>
            </ConsoleCard>
            <ConsoleCard title={m.apps} subtitle={m.appsBody(name)} icon="people-outline">
              {null}
            </ConsoleCard>
          </>
        }
      />
      <RemovePasskeyDialog session={session} tenantId={tenantId} memberId={memberId} name={name} onClose={close} passkey={open?.kind === 'remove' ? open.passkey : null} isLast={onlyKeyLeft} />
      {open?.kind === 'codes' ? <BackupCodesDialog isOpen session={session} tenantId={tenantId} memberId={memberId} name={name} onClose={close} remaining={hasApp ? twoStep.backupCodesRemaining : 0} /> : null}
      {open?.kind === 'recovery' ? <RecoveryPanel isOpen session={session} tenantId={tenantId} memberId={memberId} name={name} onClose={close} organisation={organisation} recovery={data?.recovery ?? null} verifiedDomains={verifiedDomains} /> : null}
    </div>
  );
}
