import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isApiError, passkeyCheckOf } from '@yahel/api-client';
import type { AccountDevice, PasskeyItem, SecuritySummary } from '@yahel/api-client';
import { browserPasskeyEnvironment, createPasskeyChecker } from '@yahel/auth';
import { AccountBanner, AccountCard, AccountDialog, AccountIntro, AccountItem, FlowButton, FlowIcon, FlowNotice } from '@yahel/ui';
import { useEffect, useMemo, useState } from 'react';
import { dayOf } from '../../linked-apps/linked-apps';
import { say } from '../../toasts';
import { useGuardedChange } from '../confirm';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { Loaded, SecurityScreen, failureText } from '../page';
import { deviceGroupsQuery, passkeysQuery, securityKey, summaryQuery } from '../queries';
import { isTooMany, momentOf, passkeyIconOf, passkeyNames, turnsOffTwoStep } from '../security';
import { useOnePress } from '../states';
import { CreateDialog } from './create-dialog';
import { passkeysMessages as p } from './messages';
import { RenameDialog } from './rename-dialog';
import { usePasskeyCreation } from './use-passkey-creation';

/** The last sign-in method of an account without a password: the server keeps it (409). */
const isLastSignIn = (error: unknown) => isApiError(error) && error.code === 'PASSKEY_LAST_SIGN_IN_METHOD';

/**
 * Passkeys and security keys (boards 51 to 60): the account's passkeys with where each lives, creating one here, on
 * another device or on a security key, trying it out, renaming and removing one.
 */
export function PasskeysPage() {
  const { security, account, path } = useSecurity();
  const summary = useQuery(summaryQuery(security, account));
  const passkeys = useQuery(passkeysQuery(security, account));
  const devices = useQuery(deviceGroupsQuery(security, account));
  const [refocus, setRefocus] = useState(0);
  const allDevices = useMemo(() => devices.data?.flatMap((group) => group.devices) ?? [], [devices.data]);
  return (
    <SecurityScreen title={p.title} back={path('two-step')} focusKey={refocus}>
      <Loaded query={summary}>
        {(data) => (
          <Loaded query={passkeys}>{(list) => <Passkeys summary={data} passkeys={list} devices={allDevices} onGone={() => setRefocus((count) => count + 1)} />}</Loaded>
        )}
      </Loaded>
    </SecurityScreen>
  );
}

interface PasskeysProps {
  summary: SecuritySummary;
  passkeys: readonly PasskeyItem[];
  /** The account's devices, for this device's name and each passkey's icon; empty while they load or if they can't. */
  devices: readonly AccountDevice[];
  /** The control that had focus went away, so the page's title takes it. */
  onGone: () => void;
}

function Passkeys({ summary, passkeys, devices, onGone }: PasskeysProps) {
  const { security, account, locale } = useSecurity();
  const queryClient = useQueryClient();
  const hasPassword = summary.password.set;
  const thisDevice = devices.find((device) => device.current)?.deviceName ?? null;
  const creation = usePasskeyCreation({ secondStep: summary.twoStep.on, thisDeviceName: thisDevice, securityKeyName: p.securityKeyName });
  const [allSetOn, setAllSetOn] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ passkey: { credentialId: string; name: string }; opened: number; isOpen: boolean } | null>(null);
  const [removing, setRemoving] = useState<PasskeyItem | null>(null);

  const names = passkeyNames(passkeys, p.unnamed, p.numbered);
  const nameOf = (passkey: Pick<PasskeyItem, 'credentialId'>) => names.get(passkey.credentialId) ?? p.unnamed;
  // An account without a password signs in with its passkeys: the last one stays until there is another way in.
  const keepLast = !hasPassword && passkeys.length === 1;
  const turnsOff = turnsOffTwoStep(summary.twoStep, 'passkey', passkeys.length);
  const remove = useGuardedChange<string>({
    change: 'passkey-remove',
    secondStep: summary.twoStep.on,
    run: (credentialId) => security.passkeys.remove(credentialId),
    onSuccess: async () => {
      setRemoving(null);
      await queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
      say(turnsOff ? p.removedTurnedOff : p.removed);
      onGone();
    },
  });
  const removeFailure = !remove.error ? null : isLastSignIn(remove.error) ? p.lastRefused : failureText(remove.error, isTooMany);
  const now = new Date();
  const pageFailure = failureText(creation.startError, isTooMany) ?? (removing ? null : removeFailure);

  return (
    <>
      {allSetOn ? <AllSet where={allSetOn} onClose={() => setAllSetOn(null)} /> : null}
      <AccountIntro illustration="passkey">
        <p>{p.intro}</p>
        <p>{hasPassword ? p.own : p.ownNoPassword}</p>
        {creation.supported ? (
          <div>
            <FlowButton variant="quiet" icon="plus" isPending={creation.isStarting} pendingLabel={p.gettingReady} onPress={creation.start}>
              {p.create}
            </FlowButton>
          </div>
        ) : null}
      </AccountIntro>
      {creation.supported ? null : <FlowNotice tone="warning">{p.unsupported}</FlowNotice>}
      {pageFailure ? <FlowNotice tone="danger">{pageFailure}</FlowNotice> : null}
      {passkeys.length ? (
        <AccountCard title={p.listTitle}>
          <span className="ws-acct-label">{p.yourDevices}</span>
          {passkeys.map((passkey) => {
            const name = nameOf(passkey);
            return (
              <AccountItem
                key={passkey.credentialId}
                icon={passkeyIconOf(passkey, devices)}
                title={name}
                detail={
                  <span className="ws-acct-lines">
                    <span>{p.created(dayOf(passkey.createdAt, locale, now))}</span>
                    <span>{p.lastUsed(passkey.lastUsedAt ? momentOf(passkey.lastUsedAt, now, locale, p.justNow) : p.notYet)}</span>
                    {keepLast ? <span>{p.keepLast}</span> : null}
                  </span>
                }
                action={
                  <>
                    <FlowButton variant="round" aria-label={p.rename(name)} onPress={() => setRenaming((last) => ({ passkey: { credentialId: passkey.credentialId, name: passkey.deviceName ?? '' }, opened: (last?.opened ?? 0) + 1, isOpen: true }))}>
                      <FlowIcon name="pencil" />
                    </FlowButton>
                    <FlowButton
                      variant="round"
                      aria-label={p.remove(name)}
                      isDisabled={keepLast}
                      onPress={() => {
                        remove.reset();
                        setRemoving(passkey);
                      }}
                    >
                      <FlowIcon name="close" />
                    </FlowButton>
                  </>
                }
              />
            );
          })}
        </AccountCard>
      ) : null}
      <CreateDialog creation={creation} deviceName={thisDevice ?? p.thisDevice} hasPassword={hasPassword} onDone={setAllSetOn} />
      {renaming ? <RenameDialog key={renaming.opened} passkey={renaming.passkey} isOpen={renaming.isOpen} onClose={() => setRenaming({ ...renaming, isOpen: false })} /> : null}
      <AccountDialog
        isOpen={removing !== null}
        onClose={() => setRemoving(null)}
        title={p.removeTitle}
        closeLabel={m.close}
        cancelLabel={m.cancel}
        confirmLabel={m.remove}
        pendingLabel={p.removing}
        isPending={remove.isPending}
        error={removeFailure}
        retryLabel={m.tryAgain}
        onConfirm={() => removing && remove.send(removing.credentialId)}
      >
        {removing ? (
          <>
            <p>{hasPassword ? p.removeText(nameOf(removing)) : p.removeTextNoPassword(nameOf(removing))}</p>
            {turnsOff ? <p>{p.lastStep}</p> : null}
          </>
        ) : null}
      </AccountDialog>
    </>
  );
}

/** Board 57, after a passkey is made: where it works now, and "Try it out" (board 58) with the device's own prompt. */
function AllSet({ where, onClose }: { where: string; onClose: () => void }) {
  const { security, account } = useSecurity();
  const queryClient = useQueryClient();
  const checker = useMemo(() => createPasskeyChecker(passkeyCheckOf(security.passkeys.testBegin, security.passkeys.testFinish), browserPasskeyEnvironment()), [security]);
  useEffect(() => checker.prepare(), [checker]);
  const press = useOnePress();
  const [state, setState] = useState<'idle' | 'trying' | 'works' | 'failed'>('idle');
  const tryIt = () =>
    press(async () => {
      setState('trying');
      try {
        const passed = await checker.check();
        setState(passed ? 'works' : 'idle');
        // It was used just now.
        if (passed) void queryClient.invalidateQueries({ queryKey: [...securityKey(account), 'passkeys'] });
      } catch {
        setState('failed');
      }
    });
  return (
    <>
      <AccountBanner
        title={p.allSet}
        closeLabel={m.close}
        onClose={onClose}
        action={
          <FlowButton variant="quiet" size="small" isPending={state === 'trying'} pendingLabel={p.trying} onPress={tryIt}>
            {p.tryIt}
          </FlowButton>
        }
      >
        {p.allSetText(where)}
      </AccountBanner>
      {state === 'failed' ? <FlowNotice tone="danger">{p.tryFailed}</FlowNotice> : null}
      <AccountDialog isOpen={state === 'works'} onClose={() => setState('idle')} tone="primary" title={p.tryTitle} closeLabel={m.close} confirmLabel={m.done} onConfirm={() => setState('idle')}>
        <p>{p.tryWorks}</p>
      </AccountDialog>
    </>
  );
}
