import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiClient, TotpEnrolment } from '@yahel/api-client';
import { isApiError } from '@yahel/api-client';
import { useConfirmIdentity } from '@yahel/auth';
import { AccountCard, AccountChecks, AccountCodes, AccountDialog, AccountHero, AccountPage, AccountSteps, Choice, ConfirmPersonRow, ChoiceGroup, FlowButton, FlowCheckbox, FlowLink, FlowNotice, FlowTag, FlowTextField, QrCode } from '@yahel/ui';
import { useEffect, useReducer, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { say } from '../toasts';
import { ConfirmPasswordField, failureWords, problemWords, useWithConfirm } from './confirm';
import type { Person } from './confirm';
import { securityMessages as m } from './messages';
import { securityKey, summaryQuery } from './queries';
import { WIZARD_STEPS, firstTwoStep, groupedKey, isConfirmCancelled, isTooMany, reduceTwoStep, sixDigitsOf, stepNumberOf, wizardStepOf } from './security';
import type { TwoStepState, WizardStep } from './security';
import { LoadFailed, Loading, useOnePress } from './states';

const t = m.twoStep;

export interface TwoStepPageProps {
  api: ApiClient;
  account: string;
  person: Person;
  backHref: string;
  passkeysHref: string;
  /** The set-up's step in the address (`?step=`), so Back, Forward and a reload find it. Anything else is no step. */
  step: string | undefined;
  /** Puts the set-up's step in the address: a new entry going forward, in place of the current one otherwise. */
  onStep: (step: WizardStep | undefined, replace: boolean) => void;
  /** Leaves for the overview, in place of the current entry: Back or Forward once the set-up has finished. */
  onLeave: () => void;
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

/** What went wrong that the code field cannot say: too many tries, or anything else. */
const codeFailure = (error: unknown) => (!error || isConfirmCancelled(error) || codeProblem(error) ? null : isTooMany(error) ? m.tooMany : m.failed);

function Actions({ children }: { children: ReactNode }) {
  return <div className="ws-acct-actions">{children}</div>;
}

interface FlowProps extends TwoStepPageProps {
  methods: readonly string[];
  backupCodesLeft: number;
  withPasskey: boolean;
}

/**
 * Keeps the set-up and its address in step. A move made on the page goes into the address (a new entry going forward);
 * a move of the address (Back, Forward) is followed where the set-up allows it, and the address is put back where it
 * does not. Once the set-up has finished, Back or Forward leaves for the overview.
 */
function useStepAddress(state: TwoStepState, dispatch: (event: Parameters<typeof reduceTwoStep>[1]) => void, { step: address, home, onStep, onLeave }: { step: WizardStep | undefined; home: 'intro' | 'manage'; onStep: TwoStepPageProps['onStep']; onLeave: () => void }) {
  const current = wizardStepOf(state);
  // The step the address was last brought in line with (`null` before the first time), and the one asked for since.
  const synced = useRef<WizardStep | undefined | null>(null);
  const asked = useRef<{ step: WizardStep | undefined } | null>(null);
  useEffect(() => {
    if (asked.current) {
      if (address !== asked.current.step) return;
      asked.current = null;
    }
    const put = (step: WizardStep | undefined, replace: boolean) => {
      asked.current = { step };
      onStep(step, replace);
    };
    if (synced.current === null || current !== synced.current) {
      const forward = synced.current !== null && current !== undefined && current !== 'codes' && WIZARD_STEPS.indexOf(current) > (synced.current === undefined ? -1 : WIZARD_STEPS.indexOf(synced.current));
      synced.current = current;
      if (address !== current) put(current, !forward);
      return;
    }
    if (address === current) return;
    if (state.step === 'done' || state.step === 'manage') return onLeave();
    const event = { type: 'go', step: address ?? null, home } as const;
    const next = reduceTwoStep(state, event);
    if (wizardStepOf(next) !== current) synced.current = wizardStepOf(next);
    else put(current, true);
    if (next !== state) dispatch(event);
  }, [address, current, state, home, dispatch, onStep, onLeave]);
}

function TwoStepFlow({ api, account, person, backHref, passkeysHref, step, onStep, onLeave, methods, backupCodesLeft, withPasskey }: FlowProps) {
  const address = WIZARD_STEPS.find((one) => one === step);
  const [state, dispatch] = useReducer(reduceTwoStep, undefined, () => firstTwoStep(methods, address));
  const home = methods.length ? 'manage' : 'intro';
  useStepAddress(state, dispatch, { step: address, home, onStep, onLeave });
  const numbered = stepNumberOf(state);
  return (
    <AccountPage title={t.title} back={{ href: backHref, label: m.back }} focusKey={state.step}>
      {numbered !== null ? <AccountSteps label={t.stepsLabel} steps={t.steps} current={numbered} doneLabel={t.stepDone} /> : null}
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
      {state.step === 'choose' ? <ChooseStep api={api} onBack={() => dispatch({ type: 'back', home })} onEnrolled={(enrolment) => dispatch({ type: 'enrolled', enrolment })} /> : null}
      {state.step === 'check' ? <CheckStep api={api} account={account} state={state} onBack={() => dispatch({ type: 'back', home })} onVerified={(codes) => dispatch({ type: 'verified', codes })} /> : null}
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
      {state.step === 'manage' ? (
        <ManageStep
          api={api}
          account={account}
          methods={methods}
          backupCodesLeft={backupCodesLeft}
          lostCodes={Boolean(state.lostCodes)}
          backHref={backHref}
          passkeysHref={passkeysHref}
          onAddApp={() => dispatch({ type: 'start' })}
          onRegenerated={(codes) => dispatch({ type: 'regenerated', codes })}
          onTurnedOff={(passkeyLeft) => dispatch({ type: 'turned-off', home: passkeyLeft ? 'manage' : 'intro' })}
        />
      ) : null}
    </AccountPage>
  );
}

function ConfirmStep({ api, person, withPasskey, backHref, onConfirmed }: { api: ApiClient; person: Person; withPasskey: boolean; backHref: string; onConfirmed: () => void }) {
  const identity = useConfirmIdentity(api, { withPasskey, active: true, onConfirmed });
  const failure = failureWords(identity.failure) ?? (withPasskey ? problemWords(identity.problem, true) : null);
  return (
    <form
      className="ws-acct-card"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        identity.submit();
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

function ChooseStep({ api, onBack, onEnrolled }: { api: ApiClient; onBack: () => void; onEnrolled: (enrolment: TotpEnrolment) => void }) {
  const withConfirm = useWithConfirm();
  const press = useOnePress();
  // The secret leaves the query client as soon as the set-up holds it.
  const enrol = useMutation({
    gcTime: 0,
    mutationFn: () => withConfirm(() => api.me.mfa.totpEnrol()),
    onSuccess: (enrolment) => {
      enrol.reset();
      onEnrolled(enrolment);
    },
  });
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
        <FlowButton variant="primary" isPending={enrol.isPending} onPress={() => press(() => enrol.mutateAsync())}>
          {m.next}
        </FlowButton>
      </Actions>
    </AccountCard>
  );
}

/** A six-digit code from the authenticator app, checked here before it is sent. `onType` clears what the last request said. */
function useAppCode(onType: () => void) {
  const [code, setCode] = useState('');
  const [short, setShort] = useState(false);
  return {
    /** The field, with what is wrong: too short, else `problem` (what the server said of the code). */
    field: (label: string, problem: string | null) => (
      <FlowTextField
        label={label}
        value={code}
        onChange={(value) => {
          setCode(value);
          setShort(false);
          onType();
        }}
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="123456"
        error={(short ? t.codeShort : problem) ?? undefined}
      />
    ),
    /** The code when it is six digits; otherwise says so at the field. */
    take: () => {
      const digits = sixDigitsOf(code);
      setShort(!digits);
      return digits;
    },
    clear: () => {
      setCode('');
      setShort(false);
    },
  };
}

function CheckStep({ api, account, state, onBack, onVerified }: { api: ApiClient; account: string; state: Extract<TwoStepState, { step: 'check' }>; onBack: () => void; onVerified: (codes: readonly string[]) => void }) {
  const queryClient = useQueryClient();
  const press = useOnePress();
  const [problem, setProblem] = useState<string | null>(null);
  // The backup codes leave the query client as soon as the set-up holds them.
  const verify = useMutation({
    gcTime: 0,
    mutationFn: (code: string) => api.me.mfa.totpConfirm({ code }),
    onSuccess: ({ backupCodes }) => {
      verify.reset();
      void queryClient.invalidateQueries({ queryKey: securityKey(account) });
      onVerified(backupCodes);
    },
    onError: (error) => setProblem(codeProblem(error)),
  });
  const app = useAppCode(() => {
    setProblem(null);
    if (verify.isError) verify.reset();
  });
  const failure = codeFailure(verify.error);
  return (
    <form
      className="ws-acct-card"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const code = app.take();
        if (code) press(() => verify.mutateAsync(code));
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
          {app.field(t.codeLabel, problem)}
        </div>
      </div>
      {failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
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

// The backend turns 2-Step Verification on when the app's first code is right, so this step says it is on already and
// finishes with "Done" rather than board 28's "Turn on 2-Step Verification".
function CodesStep({ state, email, onSaved, onFinish }: { state: Extract<TwoStepState, { step: 'codes' }>; email: string; onSaved: (saved: boolean) => void; onFinish: () => void }) {
  const [tried, setTried] = useState(false);
  return (
    <AccountCard title={t.codesTitle}>
      {state.then === 'done' ? <FlowNotice tone="success">{t.nowOn}</FlowNotice> : null}
      <p className="ws-acct-soft">{t.codesText}</p>
      <AccountCodes label={t.codesLabel} codes={state.codes} />
      <div className="ws-acct-actions" data-start>
        <FlowButton variant="quiet" icon="download" onPress={() => download(t.fileName, t.file(email, state.codes))}>
          {t.download}
        </FlowButton>
        <FlowButton variant="quiet" icon="printer" onPress={() => window.print()}>
          {t.print}
        </FlowButton>
      </div>
      <FlowCheckbox isSelected={state.saved} onChange={onSaved}>
        {t.saved}
      </FlowCheckbox>
      {state.saved ? null : state.held ? <FlowNotice tone="warning">{t.codesHeld}</FlowNotice> : tried ? <FlowNotice tone="warning">{t.tickSaved}</FlowNotice> : null}
      <Actions>
        <FlowButton
          variant="primary"
          onPress={() => {
            setTried(true);
            if (!state.saved) return;
            if (state.then === 'manage') say(t.newCodesSaved);
            onFinish();
          }}
        >
          {m.done}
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
  /** A reload on the backup codes lost them before they were saved: say so, and offer new ones. */
  lostCodes: boolean;
  backHref: string;
  passkeysHref: string;
  onAddApp: () => void;
  onRegenerated: (codes: readonly string[]) => void;
  onTurnedOff: (passkeyLeft: boolean) => void;
}

function ManageStep({ api, account, methods, backupCodesLeft, lostCodes, backHref, passkeysHref, onAddApp, onRegenerated, onTurnedOff }: ManageProps) {
  const queryClient = useQueryClient();
  const withConfirm = useWithConfirm();
  const [asking, setAsking] = useState<'codes' | 'off' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const settle = () => queryClient.invalidateQueries({ queryKey: securityKey(account) });
  // New backup codes leave the query client as soon as the page holds them.
  const run = useMutation({
    gcTime: 0,
    mutationFn: ({ action, code }: { action: 'codes' | 'off'; code: string }) =>
      withConfirm(async () => (action === 'codes' ? (await api.me.mfa.regenerateBackupCodes({ code })).backupCodes : (await api.me.mfa.disableTotp({ code }), null))),
    onSuccess: async (codes) => {
      run.reset();
      setAsking(null);
      await settle();
      if (codes) onRegenerated(codes);
      else {
        say(t.turnedOff, 'warning');
        onTurnedOff(methods.includes('passkey'));
      }
    },
    onError: (error) => {
      if (isConfirmCancelled(error)) run.reset();
      else setProblem(codeProblem(error));
    },
  });
  const app = useAppCode(() => {
    setProblem(null);
    if (run.isError) run.reset();
  });
  const open = (action: 'codes' | 'off') => {
    run.reset();
    app.clear();
    setProblem(null);
    setAsking(action);
  };
  const hasApp = methods.includes('totp');
  const methodNames = methods.map((method) => t.methods[method] ?? method).join(', ');
  return (
    <>
      {lostCodes && hasApp ? (
        <FlowNotice
          tone="warning"
          actions={
            <FlowButton variant="quiet" size="small" onPress={() => open('codes')}>
              {t.newCodes}
            </FlowButton>
          }
        >
          {t.codesLost}
        </FlowNotice>
      ) : null}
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
            {hasApp ? (
              <FlowButton variant="quiet" onPress={() => open('codes')}>
                {t.newCodes}
              </FlowButton>
            ) : (
              <FlowButton variant="quiet" icon="plus" onPress={onAddApp}>
                {t.addApp}
              </FlowButton>
            )}
            <FlowLink href={passkeysHref} variant="quiet" icon="passkey">
              {t.addPasskey}
            </FlowLink>
          </div>
          {hasApp ? <span className="ws-acct-note">{t.codesLeft(backupCodesLeft)}</span> : null}
        </div>
        <Actions>
          {hasApp ? (
            <FlowButton variant="destructive" onPress={() => open('off')}>
              {t.turnOff}
            </FlowButton>
          ) : null}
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
        error={codeFailure(run.error)}
        retryLabel={m.tryAgain}
        onConfirm={() => {
          const code = app.take();
          if (code && asking) run.mutate({ action: asking, code });
        }}
        fields={app.field(t.codeLabel, problem)}
      >
        <p>{asking === 'off' ? t.offText : t.newCodesText}</p>
      </AccountDialog>
    </>
  );
}
