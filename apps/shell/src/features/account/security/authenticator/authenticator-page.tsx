import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { NewBackupCodes, SecuritySummary, TotpEnrolment } from '@yahel/api-client';
import { AccountCard, AccountDialog, AccountIntro, AccountItem, FlowButton, FlowIcon, FlowNotice } from '@yahel/ui';
import { useState } from 'react';
import { say } from '../../toasts';
import { NewCodes } from '../backup-codes/new-codes';
import { useGuardedChange } from '../confirm';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { Loaded, SecurityScreen, failureText } from '../page';
import { securityKey, summaryQuery } from '../queries';
import { isTooMany, turnsOffTwoStep } from '../security';
import { authenticatorMessages as a } from './messages';
import { SetupDialog } from './setup-dialog';

/** The authenticator app (boards 66 to 71): set it up, change it for another, or remove it. */
export function AuthenticatorPage() {
  const { security, account, path } = useSecurity();
  const summary = useQuery(summaryQuery(security, account));
  const [refocus, setRefocus] = useState(0);
  return (
    <SecurityScreen title={a.title} back={path('two-step')} focusKey={refocus}>
      <Loaded query={summary}>{(data) => <Authenticator summary={data} onGone={() => setRefocus((count) => count + 1)} />}</Loaded>
    </SecurityScreen>
  );
}

/** `onGone`: the control that had focus went away, so the page's title takes it. */
function Authenticator({ summary, onGone }: { summary: SecuritySummary; onGone: () => void }) {
  const { security, account } = useSecurity();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
  const hasApp = summary.twoStep.methods.includes('totp');
  const secondStep = summary.twoStep.on;
  // The secret and its QR code, and backup codes made with the first app: held by the page only, never in the cache.
  const [enrolment, setEnrolment] = useState<TotpEnrolment | null>(null);
  const [codes, setCodes] = useState<readonly string[] | null>(null);
  const [addedNow, setAddedNow] = useState(false);
  const [removing, setRemoving] = useState(false);

  // While an app is on this is "Change authenticator app": the new one replaces it once its first code is right.
  const enrol = useGuardedChange<undefined, TotpEnrolment>({
    change: 'authenticator',
    secondStep,
    run: () => security.authenticator.enrol(),
    onSuccess: (secret) => {
      enrol.reset();
      setEnrolment(secret);
    },
  });
  const turnsOff = turnsOffTwoStep(summary.twoStep, 'totp');
  const remove = useGuardedChange({
    change: 'authenticator-remove',
    secondStep,
    run: () => security.authenticator.remove(),
    onSuccess: async () => {
      setRemoving(false);
      setAddedNow(false);
      await refresh();
      say(turnsOff ? a.removedTurnedOff : a.removed);
      onGone();
    },
  });
  const added = (answer: NewBackupCodes | null) => {
    setEnrolment(null);
    setAddedNow(true);
    if (answer?.backupCodes.length) setCodes(answer.backupCodes);
    say(hasApp ? a.changed : a.added);
    if (!hasApp) onGone();
    void refresh();
  };
  const failure = failureText(enrol.error ?? (removing ? null : remove.error), isTooMany);

  return (
    <>
      <AccountIntro illustration="authenticator">
        <p>{a.intro}</p>
        <p>{a.install}</p>
        {hasApp ? null : (
          <div>
            <FlowButton variant="quiet" icon="plus" isPending={enrol.isPending} pendingLabel={a.gettingReady} onPress={() => enrol.send(undefined)}>
              {a.setUp}
            </FlowButton>
          </div>
        )}
      </AccountIntro>
      {failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
      {hasApp ? (
        <AccountCard title={a.yours}>
          <AccountItem
            icon="qr"
            title={a.name}
            detail={addedNow ? a.addedJustNow : undefined}
            action={
              <FlowButton
                variant="round"
                aria-label={a.remove}
                onPress={() => {
                  remove.reset();
                  setRemoving(true);
                }}
              >
                <FlowIcon name="trash" />
              </FlowButton>
            }
          />
          <div className="ws-acct-item__more">
            <FlowButton variant="link" isPending={enrol.isPending} pendingLabel={a.gettingReady} onPress={() => enrol.send(undefined)}>
              {a.change}
            </FlowButton>
          </div>
        </AccountCard>
      ) : null}
      {codes ? (
        <AccountCard title={a.codesTitle}>
          <p className="ws-acct-note">{a.codesText}</p>
          <NewCodes codes={codes} />
        </AccountCard>
      ) : null}
      <SetupDialog enrolment={enrolment} onClose={() => setEnrolment(null)} onAdded={added} />
      <AccountDialog
        isOpen={removing}
        onClose={() => setRemoving(false)}
        title={a.removeTitle}
        closeLabel={m.close}
        cancelLabel={m.cancel}
        confirmLabel={a.removeConfirm}
        pendingLabel={a.removing}
        isPending={remove.isPending}
        error={failureText(remove.error, isTooMany)}
        retryLabel={m.tryAgain}
        onConfirm={() => remove.send(undefined)}
      >
        <p>{a.removeText}</p>
        {turnsOff ? <p>{a.lastStep}</p> : null}
      </AccountDialog>
    </>
  );
}
