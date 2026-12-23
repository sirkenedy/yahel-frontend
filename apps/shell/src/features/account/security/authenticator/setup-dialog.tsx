import { useMutation } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { NewBackupCodes, TotpEnrolment } from '@yahel/api-client';
import { AccountDialog, CodeInput, FlowButton, QrCode, moveFocus } from '@yahel/ui';
import { useEffect, useRef, useState } from 'react';
import { say } from '../../toasts';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { failureText } from '../page';
import { groupedKey, isTooMany, sixDigitsOf } from '../security';
import { authenticatorMessages as a } from './messages';
import type { Instruction } from './messages';

type SetupStep = 'scan' | 'key' | 'code';

/** What the server said of the code, told at the field: wrong, or the set-up ran out (its 10 minutes). */
const codeProblem = (error: unknown) => (!isApiError(error) ? null : error.code === 'MFA_INVALID' ? a.wrongCode : error.code === 'INVALID_TOKEN' ? a.expired : null);

/** One line of instructions, its key words in bold. */
const Line = ({ line: [before, strong, after] }: { line: Instruction }) => (
  <>
    {before}
    {strong ? <b>{strong}</b> : null}
    {after}
  </>
);

export interface SetupDialogProps {
  /** The secret from `enrol`, held by the page only; the dialog is open while there is one. */
  enrolment: TotpEnrolment | null;
  onClose: () => void;
  /** The first right code added the app, with what the server answered (backup codes, for the account's first app). */
  onAdded: (answer: NewBackupCodes | null) => void;
}

/** Boards 67 to 70: scan the QR code (or type the key), then the app's first code. The page says what happened. */
export function SetupDialog({ enrolment, onClose, onAdded }: SetupDialogProps) {
  const { security } = useSecurity();
  const [step, setStep] = useState<SetupStep>('scan');
  const [fromKey, setFromKey] = useState(false);
  const [code, setCode] = useState('');
  const [short, setShort] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Backup codes the server answers leave the mutation cache as soon as the page holds them.
  const verify = useMutation({
    gcTime: 0,
    mutationFn: (digits: string) => security.authenticator.confirm(digits),
    onSuccess: (answer) => {
      verify.reset();
      onAdded(answer);
    },
    onError: (error) => setProblem(codeProblem(error)),
  });

  // A step's first control takes focus when the person moves to it, since the one they pressed may have gone.
  const codeInput = useRef<HTMLInputElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const cantScan = useRef<HTMLButtonElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    moveFocus({ scan: cantScan, key: copyButton, code: codeInput }[step].current);
  }, [step]);

  const go = (next: SetupStep) => {
    if (next === 'code') setFromKey(step === 'key');
    // A code is for the app's newest one: coming back to it starts empty.
    if (step === 'code') {
      setCode('');
      setShort(false);
      setProblem(null);
    }
    setStep(next);
  };
  const back = () => go(step === 'code' && fromKey ? 'key' : 'scan');
  const close = () => {
    setStep('scan');
    setCode('');
    setShort(false);
    setProblem(null);
    verify.reset();
    onClose();
  };
  const submit = () => {
    const digits = sixDigitsOf(code);
    setShort(!digits);
    if (digits && !verify.isPending) verify.mutate(digits);
  };
  const copy = () => {
    if (!enrolment || !navigator.clipboard) return;
    navigator.clipboard.writeText(enrolment.secret).then(
      () => say(a.copied),
      () => undefined,
    );
  };
  const failure = codeProblem(verify.error) ? null : failureText(verify.error, isTooMany);

  return (
    <AccountDialog
      isOpen={enrolment !== null}
      onClose={close}
      role="dialog"
      tone="primary"
      title={step === 'key' ? a.keyTitle : a.setupTitle}
      closeLabel={m.close}
      cancelLabel={m.cancel}
      confirmLabel={step === 'code' ? a.verify : m.next}
      pendingLabel={a.checking}
      isPending={verify.isPending}
      error={failure}
      retryLabel={m.tryAgain}
      onConfirm={step === 'code' ? submit : () => go('code')}
      leading={
        step === 'scan' ? null : (
          <FlowButton variant="quiet" onPress={back} isDisabled={verify.isPending}>
            {m.back}
          </FlowButton>
        )
      }
      fields={
        step === 'code' ? (
          <CodeInput
            label={a.codeLabel}
            value={code}
            onChange={(typed) => {
              setCode(typed);
              setShort(false);
              setProblem(null);
            }}
            inputRef={codeInput}
            help={a.codeHelp}
            error={(short ? a.codeShort : problem) ?? undefined}
          />
        ) : undefined
      }
    >
      {enrolment && step === 'scan' ? (
        <>
          <ol className="ws-acct-howto">
            {a.scanSteps.map((line) => (
              <li key={line[0]}>
                <Line line={line} />
              </li>
            ))}
          </ol>
          <div className="ws-acct-howto__qr">
            <QrCode value={enrolment.otpAuthUrl} label={a.qrLabel} />
          </div>
          <FlowButton ref={cantScan} variant="link" onPress={() => go('key')}>
            {a.cantScan}
          </FlowButton>
        </>
      ) : null}
      {enrolment && step === 'key' ? (
        <ol className="ws-acct-howto">
          <li>
            <Line line={a.keySteps.tap} />
            <b>{a.keySteps.enterKey}</b>
          </li>
          <li>
            {a.keySteps.enter}
            <span className="ws-acct-howto__key">
              <span className="ws-acct-key" translate="no">
                {groupedKey(enrolment.secret)}
              </span>
              <FlowButton ref={copyButton} variant="quiet" size="small" icon="copy" aria-label={a.copyKey} onPress={copy}>
                {a.copy}
              </FlowButton>
            </span>
          </li>
          <li>
            <Line line={a.keySteps.timeBased} />
          </li>
          <li>
            <Line line={a.keySteps.add} />
          </li>
        </ol>
      ) : null}
    </AccountDialog>
  );
}
