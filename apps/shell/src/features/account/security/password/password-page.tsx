import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isConfirmRequired } from '@yahel/auth';
import { AccountCard, AccountDialog, AccountEmpty, AccountInlineButton, AccountInlineLink, FlowButton, FlowLink, FlowNotice, FlowPasswordField, PasswordStrength } from '@yahel/ui';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { dayOf } from '../../linked-apps/linked-apps';
import { say } from '../../toasts';
import { useConfirmFirst } from '../confirm';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { Loaded, SecurityScreen } from '../page';
import { securityKey, summaryQuery } from '../queries';
import { isPasswordRefused, isTooMany, newPasswordProblems, strengthOf } from '../security';
import { Loading } from '../states';
import { passwordMessages as p } from './messages';

const reveal = { showText: p.show, hideText: p.hide, showLabel: p.showPassword, hideLabel: p.hidePassword, eye: true } as const;

/**
 * Change password (board 31). "Confirm it's you" comes first, in the accounts app, so the new password is typed once
 * and never waits in an address (board 33). The change signs out other browser sessions; the "Where you'll stay signed
 * in" dialog (board 32) says what stays.
 */
export function PasswordPage() {
  const { security, account, path, locale } = useSecurity();
  const summary = useQuery(summaryQuery(security, account));
  const changedAt = summary.data?.password.changedAt;
  return (
    <SecurityScreen title={p.title} back={path()} lede={summary.data?.password.set ? p.lede(changedAt ? dayOf(changedAt, locale, new Date()) : null) : undefined}>
      <Loaded query={summary}>
        {(data) =>
          data.password.set ? (
            <ConfirmedForm />
          ) : (
            <AccountEmpty icon="passkey" title={p.noneTitle} action={<FlowLink href={path('passkeys')}>{p.nonePasskeys}</FlowLink>}>
              {p.noneLede}
            </AccountEmpty>
          )
        }
      </Loaded>
    </SecurityScreen>
  );
}

/** The form, once this tab has confirmed it's you; until then it goes to confirm. */
function ConfirmedForm() {
  const gate = useConfirmFirst('password');
  const { ask, isOpen } = gate;
  // Asked once as the page opens; after a failure, only the person's own "Try again" asks again.
  const asked = useRef(false);
  useEffect(() => {
    if (isOpen || asked.current) return;
    asked.current = true;
    ask();
  }, [isOpen, ask]);
  if (gate.error)
    return (
      <FlowNotice tone="danger" actions={<FlowButton variant="quiet" size="small" onPress={ask}>{m.tryAgain}</FlowButton>}>
        {isTooMany(gate.error) ? m.tooMany : m.confirmFailed}
      </FlowNotice>
    );
  return isOpen ? <PasswordForm onRefused={gate.again} /> : <Loading />;
}

function PasswordForm({ onRefused }: { onRefused: () => void }) {
  const { security, account, firstName, path, linkedAppsPath } = useSecurity();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [tried, setTried] = useState(false);
  const [staying, setStaying] = useState(false);
  const problems = newPasswordProblems(password, repeat);
  const strength = strengthOf(password, firstName);

  // The password is read from the form when sent, never the request's input, and the request is dropped once done.
  const change = useMutation({
    gcTime: 0,
    mutationFn: () => security.changePassword(password),
    onSuccess: async () => {
      setPassword('');
      setRepeat('');
      await queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
      say(p.changed);
      void navigate({ href: path(), replace: true });
    },
    onError: (error) => {
      if (isConfirmRequired(error)) onRefused();
    },
  });
  const refused = isPasswordRefused(change.error);
  const failed = change.isError && !refused && !isConfirmRequired(change.error);
  const submit = () => {
    setTried(true);
    if (problems.password || problems.repeat || change.isPending) return;
    change.mutate();
  };

  return (
    <>
      <p className="ws-acct-password__intro">
        {p.mayBeSignedOut} <AccountInlineButton onPress={() => setStaying(true)}>{p.whereYouStay}</AccountInlineButton>
      </p>
      <form
        className="ws-acct-password"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <AccountCard>
          <FlowPasswordField
            {...reveal}
            label={p.newPassword}
            value={password}
            onChange={(value) => {
              setPassword(value);
              if (change.isError) change.reset();
            }}
            autoComplete="new-password"
            error={tried && problems.password ? (problems.password === 'short' ? p.tooShort : p.tooLong) : refused ? p.refused : undefined}
          />
          <PasswordStrength score={strength?.score ?? 0} heading={p.strength}>
            {strength ? p.strengthLabels[strength.label] : ''}
          </PasswordStrength>
          <p className="ws-acct-note">{p.hint}</p>
          <FlowPasswordField {...reveal} label={p.confirmPassword} value={repeat} onChange={setRepeat} autoComplete="new-password" error={tried && problems.repeat ? p.mismatch : undefined} />
          {failed ? <FlowNotice tone="danger">{isTooMany(change.error) ? m.tooMany : m.failed}</FlowNotice> : null}
          <div className="ws-acct-actions">
            <FlowButton type="submit" variant="primary" isPending={change.isPending} pendingLabel={p.changing}>
              {p.change}
            </FlowButton>
          </div>
        </AccountCard>
      </form>
      <AccountDialog isOpen={staying} onClose={() => setStaying(false)} tone="primary" title={p.stay.title} closeLabel={m.close} confirmLabel={p.stay.close} onConfirm={() => setStaying(false)}>
        <ul>
          <li>{p.stay.yours}</li>
          <li>
            {p.stay.apps} <AccountInlineLink href={linkedAppsPath}>{p.stay.removeAccess}</AccountInlineLink>
          </li>
          <li>{p.stay.phones}</li>
        </ul>
        <p className="ws-acct-note">
          {p.stay.elsewhere} <AccountInlineLink href={path('devices')}>{p.stay.devices}</AccountInlineLink>
          {p.stay.end}
        </p>
      </AccountDialog>
    </>
  );
}
