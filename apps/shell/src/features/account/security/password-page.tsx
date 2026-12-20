import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiClient } from '@yahel/api-client';
import { AccountCard, AccountDialog, AccountEmpty, AccountPage, ConfirmPersonRow, FlowButton, FlowCheckbox, FlowLink, FlowPasswordField, PasswordStrength } from '@yahel/ui';
import { useEffect, useState } from 'react';
import { say } from '../toasts';
import { dayOf } from '../linked-apps/linked-apps';
import type { Person } from './confirm';
import { securityMessages as m } from './messages';
import { securityKey, summaryQuery } from './queries';
import { isPasswordRefused, isTooMany, isWrongPassword, newPasswordProblems, strengthOf } from './security';
import { LoadFailed, Loading } from './states';

export interface PasswordPageProps {
  api: ApiClient;
  account: string;
  locale: string | null;
  person: Person;
  /** The strength meter rates a password holding it no higher than Good. */
  firstName: string;
  backHref: string;
  twoStepHref: string;
  passkeysHref: string;
  /** Arrived from "No, secure my account": signing out the other devices starts ticked, and 2-Step Verification is suggested after. */
  afterNotMe: boolean;
  /** Goes to `href` in place of this page, once the password is changed. */
  go: (href: string) => void;
  pageTitle: (title: string) => string;
}

const reveal = { showText: m.confirm.show, hideText: m.confirm.hide, showLabel: m.confirm.showPassword, hideLabel: m.confirm.hidePassword };

/** Change password (board 22): the new password twice with a strength preview, then the current one to confirm. */
export function PasswordPage({ api, account, locale, person, firstName, backHref, twoStepHref, passkeysHref, afterNotMe, go, pageTitle }: PasswordPageProps) {
  const p = m.password;
  const summary = useQuery(summaryQuery(api, account));
  useEffect(() => {
    document.title = pageTitle(p.title);
  }, [pageTitle, p.title]);
  const changedAt = summary.data?.password.changedAt;
  const onChanged = () => {
    const suggest = afterNotMe && !summary.data?.twoStep.on;
    if (suggest) say(m.device.turnOnNext);
    go(suggest ? twoStepHref : backHref);
  };
  return (
    <AccountPage title={p.title} lede={summary.data?.password.set === false ? undefined : p.lede(changedAt ? dayOf(changedAt, locale, new Date()) : null)} back={{ href: backHref, label: m.back }}>
      {summary.data ? (
        summary.data.password.set ? (
          <PasswordForm api={api} account={account} person={person} firstName={firstName} otherSessions={summary.data.otherSessions} signOutFirst={afterNotMe} backHref={backHref} onChanged={onChanged} />
        ) : (
          <AccountEmpty
            icon="passkey"
            title={p.noneTitle}
            action={
              <FlowLink href={passkeysHref} variant="primary">
                {p.nonePasskeys}
              </FlowLink>
            }
          >
            {p.noneLede}
          </AccountEmpty>
        )
      ) : summary.isPending ? (
        <Loading />
      ) : (
        <LoadFailed onRetry={() => void summary.refetch()} />
      )}
    </AccountPage>
  );
}

interface PasswordFormProps {
  api: ApiClient;
  account: string;
  person: Person;
  firstName: string;
  otherSessions: number;
  /** "Sign out of other devices" starts ticked (after "No, secure my account"); the person can untick it. */
  signOutFirst: boolean;
  backHref: string;
  onChanged: () => void;
}

function PasswordForm({ api, account, person, firstName, otherSessions, signOutFirst, backHref, onChanged }: PasswordFormProps) {
  const p = m.password;
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [signOut, setSignOut] = useState(signOutFirst);
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const [current, setCurrent] = useState('');
  const [currentError, setCurrentError] = useState<string | null>(null);
  const problems = newPasswordProblems(password, repeat);
  const strength = strengthOf(password, firstName);

  // Both passwords are read from the form when sent, never the request's input, and the request is dropped once done.
  const change = useMutation({
    gcTime: 0,
    mutationFn: () => api.me.changePassword({ currentPassword: current, newPassword: password, revokeOtherSessions: signOut && otherSessions > 0 }),
    onSuccess: async () => {
      change.reset();
      setAsking(false);
      setCurrent('');
      setPassword('');
      setRepeat('');
      await queryClient.invalidateQueries({ queryKey: securityKey(account) });
      say(signOut && otherSessions > 0 ? p.changedSignedOut : p.changed);
      onChanged();
    },
    onError: (error) => {
      if (isWrongPassword(error)) setCurrentError(m.confirm.wrongPassword);
      if (isPasswordRefused(error)) {
        setAsking(false);
        setCurrent('');
      }
    },
  });
  // The server's own rule refused the new password: told at the new password, not in the dialog.
  const refused = isPasswordRefused(change.error);
  const dialogError = change.isError && !refused && !isWrongPassword(change.error) ? (isTooMany(change.error) ? m.tooMany : m.failed) : null;

  return (
    <>
      <AccountCard>
        <FlowPasswordField
          {...reveal}
          label={p.newPassword}
          value={password}
          onChange={(value) => {
            setPassword(value);
            change.reset();
          }}
          autoComplete="new-password"
          error={tried && problems.password ? (problems.password === 'short' ? p.tooShort : p.tooLong) : refused ? p.refused : undefined}
          help={p.hint}
        />
        {strength ? (
          <PasswordStrength score={strength.score}>
            {`${p.strength} ${p.strengthLabels[strength.label]}`}
          </PasswordStrength>
        ) : null}
        <FlowPasswordField {...reveal} label={p.confirmPassword} value={repeat} onChange={setRepeat} autoComplete="new-password" error={tried && problems.repeat ? p.mismatch : undefined} />
        {otherSessions > 0 ? (
          <FlowCheckbox isSelected={signOut} onChange={setSignOut}>
            <span className="ws-acct-item__text">
              <span>{p.signOut(otherSessions)}</span>
              <span className="ws-acct-note">{p.signOutNote}</span>
            </span>
          </FlowCheckbox>
        ) : null}
      </AccountCard>
      <div className="ws-acct-actions">
        <FlowLink href={backHref} variant="quiet">
          {m.cancel}
        </FlowLink>
        <FlowButton
          variant="primary"
          onPress={() => {
            setTried(true);
            if (problems.password || problems.repeat) return;
            change.reset();
            setCurrentError(null);
            setAsking(true);
          }}
        >
          {p.change}
        </FlowButton>
      </div>
      <AccountDialog
        isOpen={asking}
        onClose={() => {
          setAsking(false);
          setCurrent('');
          setCurrentError(null);
        }}
        tone="primary"
        title={m.confirm.title}
        closeLabel={m.close}
        cancelLabel={m.cancel}
        confirmLabel={p.change}
        pendingLabel={p.changing}
        isPending={change.isPending}
        error={dialogError}
        retryLabel={m.tryAgain}
        onConfirm={() => {
          if (!current) return setCurrentError(m.confirm.enterPassword);
          change.mutate();
        }}
        fields={
          <FlowPasswordField
            {...reveal}
            label={p.current}
            value={current}
            onChange={(value) => {
              setCurrent(value);
              setCurrentError(null);
              if (change.isError) change.reset();
            }}
            autoComplete="current-password"
            error={currentError ?? undefined}
          />
        }
      >
        <p>{p.currentText}</p>
        <ConfirmPersonRow person={person} />
      </AccountDialog>
    </>
  );
}
