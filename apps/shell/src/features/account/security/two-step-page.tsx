import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiClient } from '@yahel/api-client';
import { isApiError } from '@yahel/api-client';
import { AccountCard, AccountChecks, AccountCodes, AccountDialog, AccountHero, AccountPage, AccountSteps, Choice, ConfirmPersonRow, ChoiceGroup, FlowButton, FlowCheckbox, FlowLink, FlowNotice, FlowTag, FlowTextField, QrCode } from '@yahel/ui';
import { useEffect, useReducer, useState } from 'react';
import type { ReactNode } from 'react';
import { say } from '../toasts';
import { useConfirmIdentity } from '@yahel/auth';
import { ConfirmPasswordField, failureWords, problemWords, useWithConfirm } from './confirm';
import type { Person } from './confirm';
import { securityMessages as m } from './messages';
import { securityKey, summaryQuery } from './queries';
import { firstTwoStep, groupedKey, isConfirmCancelled, reduceTwoStep, sixDigitsOf, stepNumberOf } from './security';
import type { TwoStepState } from './security';
import { LoadFailed, Loading } from './states';

const t = m.twoStep;

export interface TwoStepPageProps {
  api: ApiClient;
  account: string;
  person: Person;
  backHref: string;
  passkeysHref: string;
  pageTitle: (title: string) => string;
}

/** 2-Step Verification (boards 23 to 30): why, confirm it's you, the authenticator app, backup codes, on, and managing it. */
export function TwoStepPage(props: TwoStepPageProps) {
  const summary = useQuery(summaryQuery(props.api, props.account));
  useEffect(() => {
    document.title = props.pageTitle(t.title);
  }, [props]);
  if (summary.data) return <TwoStepFlow {...props} methods={summary.data.twoStep.methods} backupCodesLeft={summary.data.twoStep.backupCodesLeft} withPasskey={!summary.data.password.set} />;
  return (
    <AccountPage title={t.title} back={{ href: props.backHref, label: m.back }}>
      {summary.isPending ? <Loading /> : <LoadFailed onRetry={() => void summary.refetch()} />}
    </AccountPage>
  );
}

/** The code from the app, and what is wrong with it. */
const codeProblem = (error: unknown) => {
  if (!isApiError(error)) return null;
  if (error.code === 'MFA_INVALID') return t.wrongCode;
  if (error.code === 'INVALID_TOKEN') return t.expired;
  return null;
};

function Actions({ children }: { children: ReactNode }) {
  return <div className="ws-acct-actions">{children}</div>;
}

interface FlowProps extends TwoStepPageProps {
  methods: readonly string[];
  backupCodesLeft: number;
  withPasskey: boolean;
}

function TwoStepFlow({ api, account, person, backHref, passkeysHref, methods, backupCodesLeft, withPasskey }: FlowProps) {
  const [state, dispatch] = useReducer(reduceTwoStep, methods, firstTwoStep);
  const step = stepNumberOf(state);
  return (
    <AccountPage title={t.title} back={{ href: backHref, label: m.back }} focusKey={state.step}>
      {step !== null ? <AccountSteps label={t.stepsLabel} steps={t.steps} current={step} doneLabel={t.stepDone} /> : null}
      {state.step === 'intro' ? (
        <AccountCard>
          <AccountHero icon="shield" />
          <h2>{t.introTitle}</h2>
          <p className="ws-acct-soft">{t.introText}</p>
          <AccountChecks items={t.introPoints} />
          <Actions>
            <FlowLink href={backHref} variant="quiet">
              {t.notNow}
            </FlowLink>
            <FlowButton variant="primary" onPress={() => dispatch({ type: 'start' })}>
              {t.start}
            </FlowButton>
          </Actions>
        </AccountCard>
      ) : null}
      {state.step === 'confirm' ? <ConfirmStep api={api} person={person} withPasskey={withPasskey} backHref={backHref} onConfirmed={() => dispatch({ type: 'confirmed' })} /> : null}
      {state.step === 'choose' ? <ChooseStep api={api} onBack={() => dispatch({ type: 'back' })} onEnrolled={(enrolment) => dispatch({ type: 'enrolled', enrolment })} /> : null}
      {state.step === 'check' ? <CheckStep api={api} account={account} state={state} onBack={() => dispatch({ type: 'back' })} onVerified={(codes) => dispatch({ type: 'verified', codes })} /> : null}
      {state.step === 'codes' ? <CodesStep state={state} email={person.email} onSaved={(saved) => dispatch({ type: 'saved', saved })} onFinish={() => dispatch({ type: 'finish' })} /> : null}
      {state.step === 'done' ? (
        <AccountCard>
          <AccountHero icon="shield-check" tone="success" />
          <h2>{t.onTitle}</h2>
          <p className="ws-acct-soft">
            {t.onText} <b>{t.methods.totp}</b>.
          </p>
          <FlowNotice tone="info" icon="passkey">
            {t.passkeyTip}
          </FlowNotice>
          <Actions>
            <FlowLink href={passkeysHref} variant="quiet">
              {t.addPasskey}
            </FlowLink>
            <FlowLink href={backHref} variant="primary">
              {m.done}
            </FlowLink>
          </Actions>
        </AccountCard>
      ) : null}
      {state.step === 'manage' ? <ManageStep api={api} account={account} methods={methods} backupCodesLeft={backupCodesLeft} backHref={backHref} passkeysHref={passkeysHref} onRegenerated={(codes) => dispatch({ type: 'regenerated', codes })} onTurnedOff={() => dispatch({ type: 'turned-off' })} /> : null}
    </AccountPage>
  );
}

function ConfirmStep({ api, person, withPasskey, backHref, onConfirmed }: { api: ApiClient; person: Person; withPasskey: boolean; backHref: string; onConfirmed: () => void }) {
  const identity = useConfirmIdentity(api, { withPasskey, onConfirmed });
  const failure = failureWords(identity.failure) ?? (withPasskey ? problemWords(identity.problem, true) : null);
  return (
    <form
      className="ws-acct-card"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!identity.isPending) identity.submit();
      }}
    >
      <h2>{m.confirm.title}</h2>
      <p>{withPasskey ? m.confirm.passkeyText : m.confirm.text}</p>
      <ConfirmPersonRow person={person} />
      {withPasskey ? null : <ConfirmPasswordField identity={identity} />}
      {failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
      <Actions>
        <FlowLink href={backHref} variant="quiet">
          {m.cancel}
        </FlowLink>
        <FlowButton type="submit" variant="primary" isPending={identity.isPending} pendingLabel={m.confirm.checking}>
          {withPasskey ? m.confirm.usePasskey : m.next}
        </FlowButton>
      </Actions>
    </form>
  );
}

function ChooseStep({ api, onBack, onEnrolled }: { api: ApiClient; onBack: () => void; onEnrolled: (enrolment: Awaited<ReturnType<ApiClient['me']['mfa']['totpEnrol']>>) => void }) {
  const withConfirm = useWithConfirm();
  const enrol = useMutation({ mutationFn: () => withConfirm(() => api.me.mfa.totpEnrol()), onSuccess: onEnrolled });
  return (
    <AccountCard title={t.chooseTitle}>
      <ChoiceGroup label={t.chooseLabel} value="totp" onChange={() => undefined}>
        <Choice value="totp" detail={t.appDetail}>
          {t.app}
        </Choice>
      </ChoiceGroup>
      {enrol.isError && !isConfirmCancelled(enrol.error) ? <FlowNotice tone="danger">{m.failed}</FlowNotice> : null}
      <Actions>
        <FlowButton variant="quiet" onPress={onBack}>
          {m.back}
        </FlowButton>
        <FlowButton variant="primary" isPending={enrol.isPending} onPress={() => enrol.mutate()}>
          {m.next}
        </FlowButton>
      </Actions>
    </AccountCard>
  );
}

/** A six-digit code from the authenticator app, checked here before it is sent. */
function useAppCode() {
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  return {
    code,
    problem,
    setProblem,
    field: (label = t.codeLabel) => (
      <FlowTextField
        label={label}
        value={code}
        onChange={(value) => {
          setCode(value);
          setProblem(null);
        }}
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="123456"
        error={problem ?? undefined}
      />
    ),
    /** The code when it is six digits; otherwise says so at the field. */
    take: () => {
      const digits = sixDigitsOf(code);
      if (!digits) setProblem(t.codeShort);
      return digits;
    },
    clear: () => {
      setCode('');
      setProblem(null);
    },
  };
}

function CheckStep({ api, account, state, onBack, onVerified }: { api: ApiClient; account: string; state: Extract<TwoStepState, { step: 'check' }>; onBack: () => void; onVerified: (codes: readonly string[]) => void }) {
  const queryClient = useQueryClient();
  const app = useAppCode();
  const verify = useMutation({
    mutationFn: (code: string) => api.me.mfa.totpConfirm({ code }),
    onSuccess: ({ backupCodes }) => {
      void queryClient.invalidateQueries({ queryKey: securityKey(account) });
      onVerified(backupCodes);
    },
    onError: (error) => app.setProblem(codeProblem(error)),
  });
  const failed = verify.isError && !codeProblem(verify.error);
  return (
    <form
      className="ws-acct-card"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const code = app.take();
        if (code && !verify.isPending) verify.mutate(code);
      }}
    >
      <h2>{t.checkTitle}</h2>
      <div className="ws-acct-qrrow">
        <QrCode value={state.enrolment.otpAuthUrl} label={t.qrLabel} />
        <div>
          <p>{t.scan}</p>
          <span className="ws-acct-key" translate="no">
            {groupedKey(state.enrolment.secret)}
          </span>
          {app.field()}
        </div>
      </div>
      {failed ? <FlowNotice tone="danger">{m.failed}</FlowNotice> : null}
      <Actions>
        <FlowButton variant="quiet" onPress={onBack}>
          {m.back}
        </FlowButton>
        <FlowButton type="submit" variant="primary" isPending={verify.isPending}>
          {m.next}
        </FlowButton>
      </Actions>
    </form>
  );
}

/** Saves the codes as a text file on this device. Nothing is sent anywhere. */
const download = (name: string, text: string) => {
  const address = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 0);
};

function CodesStep({ state, email, onSaved, onFinish }: { state: Extract<TwoStepState, { step: 'codes' }>; email: string; onSaved: (saved: boolean) => void; onFinish: () => void }) {
  const [tried, setTried] = useState(false);
  return (
    <AccountCard title={t.codesTitle}>
      <p className="ws-acct-soft">{t.codesText}</p>
      <AccountCodes label={t.codesLabel} codes={state.codes} />
      <div className="ws-acct-actions" data-start>
        <FlowButton variant="quiet" icon="download" onPress={() => download(t.fileName, t.file(email, state.codes))}>
          {t.download}
        </FlowButton>
        <FlowButton variant="quiet" icon="document" onPress={() => window.print()}>
          {t.print}
        </FlowButton>
      </div>
      <FlowCheckbox isSelected={state.saved} onChange={onSaved}>
        {t.saved}
      </FlowCheckbox>
      {tried && !state.saved ? <FlowNotice tone="warning">{t.tickSaved}</FlowNotice> : null}
      <Actions>
        <FlowButton
          variant="primary"
          icon={state.then === 'done' ? 'shield' : undefined}
          onPress={() => {
            setTried(true);
            if (!state.saved) return;
            if (state.then === 'done') say(t.turnedOn);
            else say(t.newCodesSaved);
            onFinish();
          }}
        >
          {state.then === 'done' ? t.turnOn : m.done}
        </FlowButton>
      </Actions>
    </AccountCard>
  );
}

interface ManageProps {
  api: ApiClient;
  account: string;
  methods: readonly string[];
  backupCodesLeft: number;
  backHref: string;
  passkeysHref: string;
  onRegenerated: (codes: readonly string[]) => void;
  onTurnedOff: () => void;
}

function ManageStep({ api, account, methods, backupCodesLeft, backHref, passkeysHref, onRegenerated, onTurnedOff }: ManageProps) {
  const queryClient = useQueryClient();
  const withConfirm = useWithConfirm();
  const [asking, setAsking] = useState<'codes' | 'off' | null>(null);
  const app = useAppCode();
  const settle = () => queryClient.invalidateQueries({ queryKey: securityKey(account) });
  const run = useMutation({
    mutationFn: ({ action, code }: { action: 'codes' | 'off'; code: string }) =>
      withConfirm(async () => (action === 'codes' ? (await api.me.mfa.regenerateBackupCodes({ code })).backupCodes : (await api.me.mfa.disableTotp({ code }), null))),
    onSuccess: async (codes) => {
      setAsking(null);
      app.clear();
      await settle();
      if (codes) onRegenerated(codes);
      else {
        say(t.turnedOff, 'warning');
        onTurnedOff();
      }
    },
    onError: (error) => {
      if (isConfirmCancelled(error)) run.reset();
      else app.setProblem(codeProblem(error));
    },
  });
  const open = (action: 'codes' | 'off') => {
    run.reset();
    app.clear();
    setAsking(action);
  };
  const failure = run.isError && !isConfirmCancelled(run.error) && !codeProblem(run.error) ? m.failed : null;
  const methodNames = methods.map((method) => t.methods[method] ?? method).join(', ');
  return (
    <>
      <AccountCard>
        <p className="ws-acct-item">
          <FlowTag tone="success" icon="check">
            {t.on}
          </FlowTag>
          <span className="ws-acct-item__text">
            <span>
              {t.yourStep} <b>{methodNames}</b>
            </span>
          </span>
        </p>
        <div className="ws-acct-section">
          <span className="ws-acct-label">{t.backup}</span>
          <div className="ws-acct-actions" data-start>
            <FlowButton variant="quiet" onPress={() => open('codes')}>
              {t.newCodes}
            </FlowButton>
            <FlowLink href={passkeysHref} variant="quiet" icon="passkey">
              {t.addPasskey}
            </FlowLink>
          </div>
          <span className="ws-acct-note">{t.codesLeft(backupCodesLeft)}</span>
        </div>
        <Actions>
          <FlowButton variant="destructive" onPress={() => open('off')}>
            {t.turnOff}
          </FlowButton>
          <FlowLink href={backHref} variant="primary">
            {m.done}
          </FlowLink>
        </Actions>
      </AccountCard>
      <AccountDialog
        isOpen={asking !== null}
        onClose={() => setAsking(null)}
        tone={asking === 'off' ? 'danger' : 'primary'}
        title={asking === 'off' ? t.offTitle : t.newCodesTitle}
        closeLabel={m.close}
        cancelLabel={asking === 'off' ? t.keepOn : m.cancel}
        confirmLabel={asking === 'off' ? t.turnOff : t.getCodes}
        pendingLabel={asking === 'off' ? t.turningOff : t.getting}
        isPending={run.isPending}
        error={failure}
        retryLabel={m.tryAgain}
        onConfirm={() => {
          const code = app.take();
          if (code && asking) run.mutate({ action: asking, code });
        }}
        fields={app.field()}
      >
        <p>{asking === 'off' ? t.offText : t.newCodesText}</p>
      </AccountDialog>
    </>
  );
}
