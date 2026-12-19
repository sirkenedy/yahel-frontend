import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiClient } from '@yahel/api-client';
import { isApiError } from '@yahel/api-client';
import { AccountCard, AccountDialog, AccountEmpty, AccountPage, FlowButton, FlowCheckbox, FlowLink, FlowPasswordField, PasswordStrength } from '@yahel/ui';
import { useEffect, useState } from 'react';
import { say } from '../toasts';
import { dayOf } from '../linked-apps/linked-apps';
import { securityMessages as m } from './messages';
import { securityKey, summaryQuery } from './queries';
import { isTooMany, isWrongPassword, newPasswordProblems, strengthOf } from './security';
import { LoadFailed, Loading } from './states';

export interface PasswordPageProps {
  api: ApiClient;
  account: string;
  locale: string | null;
  backHref: string;
  /** Where the page goes once the password is changed: back, or on to 2-Step Verification after "Not you". */
  onChanged: (twoStepOn: boolean) => void;
  pageTitle: (title: string) => string;
}

const reveal = { showText: m.confirm.show, hideText: m.confirm.hide, showLabel: m.confirm.showPassword, hideLabel: m.confirm.hidePassword };

/** Change password (board 22): the new password twice with a strength preview, then the current one to confirm. */
export function PasswordPage({ api, account, locale, backHref, onChanged, pageTitle }: PasswordPageProps) {
  const p = m.password;
  const summary = useQuery(summaryQuery(api, account));
  useEffect(() => {
    document.title = pageTitle(p.title);
  }, [pageTitle, p.title]);
  const changedAt = summary.data?.password.changedAt;
  return (
    <AccountPage title={p.title} lede={summary.data?.password.set === false ? undefined : p.lede(changedAt ? dayOf(changedAt, locale) : null)} back={{ href: backHref, label: m.back }}>
      {summary.data ? (
        summary.data.password.set ? (
          <PasswordForm api={api} account={account} otherSessions={summary.data.otherSessions} backHref={backHref} onChanged={() => onChanged(summary.data!.twoStep.on)} />
        ) : (
          <AccountEmpty icon="passkey" title={p.noneTitle}>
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

function PasswordForm({ api, account, otherSessions, backHref, onChanged }: { api: ApiClient; account: string; otherSessions: number; backHref: string; onChanged: () => void }) {
  const p = m.password;
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [signOut, setSignOut] = useState(false);
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const [current, setCurrent] = useState('');
  const [currentError, setCurrentError] = useState<string | null>(null);
  const problems = newPasswordProblems(password, repeat);
  const strength = strengthOf(password);

  const change = useMutation({
    mutationFn: () => api.me.changePassword({ currentPassword: current, newPassword: password, revokeOtherSessions: signOut && otherSessions > 0 }),
    onSuccess: async () => {
      setAsking(false);
      setCurrent('');
      await queryClient.invalidateQueries({ queryKey: securityKey(account) });
      say(signOut && otherSessions > 0 ? p.changedSignedOut : p.changed);
      onChanged();
    },
    onError: (error) => {
      if (isWrongPassword(error)) setCurrentError(m.confirm.wrongPassword);
      if (isApiError(error) && error.status === 400) {
        setAsking(false);
        setCurrent('');
      }
    },
  });
  // The server's own rule refused the new password: told at the new password, not in the dialog.
  const refused = isApiError(change.error) && change.error.status === 400;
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
          error={tried && problems.password ? p.tooShort : refused ? p.refused : undefined}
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
            }}
            autoComplete="current-password"
            error={currentError ?? undefined}
          />
        }
      >
        <p>{p.currentText}</p>
      </AccountDialog>
    </>
  );
}
