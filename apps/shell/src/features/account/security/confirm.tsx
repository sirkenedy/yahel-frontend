import type { ApiClient } from '@yahel/api-client';
import { useConfirmGate, useConfirmIdentity } from '@yahel/auth';
import type { ConfirmFailure, ConfirmProblem, WithConfirm } from '@yahel/auth';
import { ConfirmIdentityDialog, FlowPasswordField } from '@yahel/ui';
import type { ConfirmPerson } from '@yahel/ui';
import { useQuery } from '@tanstack/react-query';
import { createContext, use, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { securityMessages as m } from './messages';
import { summaryQuery } from './queries';

export type Person = ConfirmPerson;

const c = m.confirm;
export const confirmLabels = { title: c.title, text: c.text, passkeyText: c.passkeyText, password: c.password, next: m.next, usePasskey: c.usePasskey, checking: c.checking, cancel: m.cancel, close: m.close, tryAgain: m.tryAgain, show: c.show, hide: c.hide, showPassword: c.showPassword, hidePassword: c.hidePassword };

/** The words for what `useConfirmIdentity` found wrong: at the field, and in the dialog. */
export const problemWords = (problem: ConfirmProblem, withPasskey: boolean) => (problem === 'empty' ? c.enterPassword : problem === 'wrong' ? (withPasskey ? c.passkeyFailed : c.wrongPassword) : null);
export const failureWords = (failure: ConfirmFailure) => (failure === 'too-many' ? m.tooMany : failure === 'failed' ? m.failed : null);

/** The password field of "Confirm it's you", where the step shows inline (2-Step Verification's first step). */
export function ConfirmPasswordField({ identity }: { identity: ReturnType<typeof useConfirmIdentity> }) {
  return (
    <FlowPasswordField
      label={c.password}
      value={identity.password}
      onChange={identity.setPassword}
      error={problemWords(identity.problem, false) ?? undefined}
      autoComplete="current-password"
      showText={c.show}
      hideText={c.hide}
      showLabel={c.showPassword}
      hideLabel={c.hidePassword}
    />
  );
}

const ConfirmContext = createContext<WithConfirm | null>(null);

/** Runs a request, asking "Confirm it's you" first when the server wants it (`CONFIRM_REQUIRED`, from any route), then once more. */
export const useWithConfirm = () => {
  const withConfirm = use(ConfirmContext);
  if (!withConfirm) throw new Error('useWithConfirm needs a ConfirmProvider');
  return withConfirm;
};

/**
 * The one "Confirm it's you" dialog of Security and sign-in, for every request that needs it. Render it keyed by the
 * account, so nothing held for one account is answered by another. `place` is the address shown: when it changes
 * (Back, a link), whatever is held is ended, so a confirm never makes a change on a page that is no longer showing.
 */
export function ConfirmProvider({ api, account, person, place, children }: { api: ApiClient; account: string; person: Person; place: string; children: ReactNode }) {
  const summary = useQuery(summaryQuery(api, account));
  // Until the summary says, the password is asked for; the server's answer that there is none turns the dialog to the passkey.
  const [noPassword, setNoPassword] = useState(false);
  const withPasskey = summary.data ? summary.data.password.set === false : noPassword;
  const gate = useConfirmGate();
  const identity = useConfirmIdentity(api, { withPasskey, active: gate.isOpen, onConfirmed: gate.confirmed, onNoPassword: () => setNoPassword(true) });
  const { cancel } = gate;
  const { reset } = identity;
  useEffect(
    () => () => {
      cancel();
      reset();
    },
    [place, cancel, reset],
  );
  const { isError: summaryFailed, refetch } = summary;
  useEffect(() => {
    if (gate.isOpen && summaryFailed) void refetch();
  }, [gate.isOpen, summaryFailed, refetch]);
  const wrongPasskey = withPasskey ? problemWords(identity.problem, true) : null;
  return (
    <ConfirmContext value={gate.withConfirm}>
      {children}
      <ConfirmIdentityDialog
        isOpen={gate.isOpen}
        onClose={() => {
          identity.reset();
          gate.cancel();
        }}
        withPasskey={withPasskey}
        person={person}
        password={identity.password}
        onPasswordChange={identity.setPassword}
        fieldError={withPasskey ? null : problemWords(identity.problem, false)}
        error={failureWords(identity.failure) ?? wrongPasskey}
        isPending={identity.isPending}
        onConfirm={identity.submit}
        labels={confirmLabels}
      />
    </ConfirmContext>
  );
}
