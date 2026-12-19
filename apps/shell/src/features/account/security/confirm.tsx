import type { ApiClient } from '@yahel/api-client';
import { useConfirmGate, useConfirmIdentity } from '@yahel/auth';
import type { ConfirmFailure, ConfirmProblem, WithConfirm } from '@yahel/auth';
import { ConfirmIdentityDialog, FlowPasswordField } from '@yahel/ui';
import type { ConfirmPerson } from '@yahel/ui';
import { useQuery } from '@tanstack/react-query';
import { createContext, use } from 'react';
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

/** The one "Confirm it's you" dialog of Security and sign-in, for every request that needs it. */
export function ConfirmProvider({ api, account, person, children }: { api: ApiClient; account: string; person: Person; children: ReactNode }) {
  const summary = useQuery(summaryQuery(api, account));
  const withPasskey = summary.data?.password.set === false;
  const gate = useConfirmGate();
  const identity = useConfirmIdentity(api, { withPasskey, onConfirmed: gate.confirmed });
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
