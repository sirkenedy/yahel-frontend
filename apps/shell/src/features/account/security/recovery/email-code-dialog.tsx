import { useMutation } from '@tanstack/react-query';
import type { CodeSent } from '@yahel/api-client';
import { isApiError } from '@yahel/api-client';
import { isConfirmRequired } from '@yahel/auth';
import { AccountCodeDialog, FlowButton } from '@yahel/ui';
import { useEffect, useState } from 'react';
import { say } from '../../toasts';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { failureText } from '../page';
import { isTooMany } from '../security';
import { recoveryEmailMessages as e } from './messages';

/** A code sent to the address typed (kept here only, never cached), and when another may be sent. */
export interface SentCode {
  email: string;
  sentTo: string;
  resendAt: number;
  sendsLeft: number;
}

export const sentCodeOf = (email: string, sent: CodeSent, now = Date.now()): SentCode => ({ email, sentTo: sent.sentTo, resendAt: now + sent.resendInSeconds * 1000, sendsLeft: sent.sendsLeft });

const hasCode = (error: unknown, code: string) => isApiError(error) && error.code === code;

const secondsUntil = (at: number) => Math.max(0, Math.ceil((at - Date.now()) / 1000));

/** Seconds until `at`, counted down once a second; 0 once it has passed. */
function useSecondsUntil(at: number) {
  const [count, setCount] = useState(() => ({ at, seconds: secondsUntil(at) }));
  // A new code starts a new wait at once, not at the next tick.
  if (count.at !== at) setCount({ at, seconds: secondsUntil(at) });
  useEffect(() => {
    const timer = setInterval(() => {
      const seconds = secondsUntil(at);
      setCount({ at, seconds });
      if (seconds === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [at]);
  return count.seconds;
}

export interface EmailCodeDialogProps {
  sent: SentCode;
  onResent: (sent: SentCode) => void;
  onClose: () => void;
  onVerified: () => void | Promise<void>;
  /** Sending a new code needed "Confirm it's you" again. */
  onConfirmAgain: (refusal: unknown) => void;
}

/** "Enter the code" for the recovery email (board 35): six boxes, "Send a new code" once the wait is over, and Verify. */
export function EmailCodeDialog({ sent, onResent, onClose, onVerified, onConfirmAgain }: EmailCodeDialogProps) {
  const { security } = useSecurity();
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | undefined>(undefined);
  const wait = useSecondsUntil(sent.resendAt);
  const verify = useMutation({
    gcTime: 0,
    mutationFn: (typed: string) => security.recovery.verifyEmail(typed),
    onSuccess: () => onVerified(),
    onError: (error) => {
      if (hasCode(error, 'INVALID_TOKEN')) setCodeError(e.wrongCode);
      else if (hasCode(error, 'TOKEN_MAX_ATTEMPTS')) {
        setCode('');
        setCodeError(e.tooManyTries);
      } else return;
      verify.reset();
    },
  });
  const resend = useMutation({
    gcTime: 0,
    mutationFn: () => security.recovery.sendEmailCode(sent.email),
    onSuccess: (again) => {
      setCode('');
      setCodeError(undefined);
      onResent(sentCodeOf(sent.email, again));
      say(e.newSent(again.sentTo));
    },
    onError: (error) => {
      if (isConfirmRequired(error)) onConfirmAgain(error);
    },
  });
  const otherFailure = failureText(verify.error ?? (isConfirmRequired(resend.error) ? null : resend.error), isTooMany);
  return (
    <AccountCodeDialog
      isOpen
      onClose={onClose}
      title={e.codeTitle}
      codeLabel={e.codeLabel}
      code={code}
      onCodeChange={(typed) => {
        setCode(typed);
        setCodeError(undefined);
      }}
      codeError={codeError}
      resend={
        sent.sendsLeft > 0 ? (
          <FlowButton variant="link" icon="reset" isDisabled={wait > 0 || resend.isPending || verify.isPending} onPress={() => resend.mutate()}>
            {wait > 0 ? e.sendNewIn(wait) : e.sendNew}
          </FlowButton>
        ) : null
      }
      closeLabel={m.close}
      cancelLabel={m.cancel}
      confirmLabel={e.verify}
      pendingLabel={e.verifying}
      isPending={verify.isPending}
      error={otherFailure}
      onConfirm={() => {
        if (code.length !== 6) return setCodeError(e.allDigits);
        verify.mutate(code);
      }}
    >
      <p>
        {e.sentTo} <b>{sent.sentTo}</b>
        {e.mayTakeAMinute}
      </p>
    </AccountCodeDialog>
  );
}
