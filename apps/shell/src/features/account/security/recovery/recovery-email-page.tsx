import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { RecoveryMethods } from '@yahel/api-client';
import { isConfirmRequired } from '@yahel/auth';
import { AccountCard, AccountItem, FlowButton, FlowLink, FlowNotice, FlowTextField, moveFocus } from '@yahel/ui';
import { useEffect, useRef, useState } from 'react';
import { say } from '../../toasts';
import { useConfirmFirst } from '../confirm';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { failureText, Loaded, SecurityScreen } from '../page';
import { recoveryQuery, securityKey } from '../queries';
import { isEmailAddress, isTooMany } from '../security';
import { EmailCodeDialog, sentCodeOf } from './email-code-dialog';
import type { SentCode } from './email-code-dialog';
import { recoveryEmailMessages as e } from './messages';

/** The server's own refusal of the address: not one, or the account's own email. */
const refusalOf = (error: unknown) => (isApiError(error) ? (error.status === 400 ? e.badEmail : error.status === 422 ? e.outsideYahel : null) : null);

/**
 * Recovery email (board 35): the address, whether it is verified, and a change: "Confirm it's you" first, then the address
 * typed, a 6-digit code emailed there and entered, and it is set and usable at once.
 */
export function RecoveryEmailPage() {
  const { security, account, path } = useSecurity();
  const recovery = useQuery(recoveryQuery(security, account));
  return (
    <SecurityScreen title={e.title} lede={e.lede} back={path()}>
      <Loaded query={recovery}>{(data) => <RecoveryEmail email={data.recoveryEmail} />}</Loaded>
    </SecurityScreen>
  );
}

function RecoveryEmail({ email }: { email: RecoveryMethods['recoveryEmail'] }) {
  const { account, path } = useSecurity();
  const queryClient = useQueryClient();
  const typing = useConfirmFirst('recovery-email');
  // "Send code" for the address already set: it is only shown masked, so it is typed again.
  const [again, setAgain] = useState(false);
  const [sent, setSent] = useState<SentCode | null>(null);
  const isSet = email.configured && Boolean(email.value);
  const confirmFailure = typing.error ? (isTooMany(typing.error) ? m.tooMany : m.confirmFailed) : null;
  const open = (sameAddress: boolean) => {
    setAgain(sameAddress);
    typing.ask();
  };

  return (
    <>
      {confirmFailure ? <FlowNotice tone="danger">{confirmFailure}</FlowNotice> : null}
      {typing.isOpen ? (
        <EmailForm
          sameAddress={again}
          onCancel={typing.close}
          onConfirmAgain={typing.again}
          onSent={(code) => {
            typing.close();
            setSent(code);
          }}
        />
      ) : (
        <AccountCard>
          <AccountItem
            icon="mail"
            title={isSet ? email.value : e.none}
            detail={isSet ? (email.verified ? e.verified : e.notVerified) : undefined}
            action={
              <FlowButton variant="quiet" size="small" isPending={typing.isLeaving && !again} pendingLabel={m.confirming} onPress={() => open(false)}>
                {isSet ? e.change : e.add}
              </FlowButton>
            }
          />
          {isSet && !email.verified ? (
            <FlowNotice
              tone="warning"
              actions={
                <FlowButton variant="primary" size="small" icon="send" isPending={typing.isLeaving && again} pendingLabel={m.confirming} onPress={() => open(true)}>
                  {e.sendCode}
                </FlowButton>
              }
            >
              {e.sendCodeText}
            </FlowNotice>
          ) : null}
        </AccountCard>
      )}
      <div className="ws-acct-actions">
        <FlowLink href={path()} variant="primary">
          {m.done}
        </FlowLink>
      </div>
      {sent ? (
        <EmailCodeDialog
          sent={sent}
          onResent={setSent}
          onClose={() => setSent(null)}
          onConfirmAgain={(refusal) => {
            setSent(null);
            typing.again(refusal);
          }}
          onVerified={async () => {
            setSent(null);
            await queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
            say(e.verifiedToast);
          }}
        />
      ) : null}
    </>
  );
}

function EmailForm({ sameAddress, onCancel, onConfirmAgain, onSent }: { sameAddress: boolean; onCancel: () => void; onConfirmAgain: (refusal: unknown) => void; onSent: (sent: SentCode) => void }) {
  const { security } = useSecurity();
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => moveFocus(field.current), []);
  // The address is the request's input: the request is dropped once done.
  const send = useMutation({
    gcTime: 0,
    mutationFn: (address: string) => security.recovery.sendEmailCode(address),
    onSuccess: (code, address) => onSent(sentCodeOf(address, code)),
    onError: (error) => {
      if (isConfirmRequired(error)) return onConfirmAgain(error);
      const refused = refusalOf(error);
      if (!refused) return;
      send.reset();
      setProblem(refused);
    },
  });
  return (
    <form
      className="ws-acct-card"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const address = typed.trim().toLowerCase();
        if (!isEmailAddress(address)) return setProblem(e.badEmail);
        if (!send.isPending) send.mutate(address);
      }}
    >
      <FlowTextField
        label={sameAddress ? e.sameEmail : e.newEmail}
        help={sameAddress ? e.typeAgain : undefined}
        type="email"
        inputMode="email"
        autoComplete="email"
        spellCheck="false"
        placeholder={e.placeholder}
        value={typed}
        onChange={(value) => {
          setTyped(value);
          setProblem(null);
          if (send.isError) send.reset();
        }}
        error={problem ?? undefined}
        isSensitive
        inputRef={field}
      />
      {send.isError && !problem && !isConfirmRequired(send.error) ? <FlowNotice tone="danger">{failureText(send.error, isTooMany)}</FlowNotice> : null}
      <div className="ws-acct-actions">
        <FlowButton variant="quiet" isDisabled={send.isPending} onPress={onCancel}>
          {m.cancel}
        </FlowButton>
        <FlowButton type="submit" variant="primary" isPending={send.isPending} pendingLabel={e.sending}>
          {e.next}
        </FlowButton>
      </div>
    </form>
  );
}
