import { useMutation } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { Choice, ChoiceGroup, ConsoleDialog, ConsolePoints, FlowButton, FlowCheckbox, FlowIcon, FlowNotice, FlowPasswordField, FlowSwitch, PasswordStrength } from '@yahel/ui';
import type { FlowIconName } from '@yahel/ui';
import { useState } from 'react';
import { notify } from '../../toast';
import { actionMessages as m, userMessages as u } from './messages';
import { failureOf, useRefreshUsers } from './user-actions';
import type { useMemberChange } from './user-actions';

type Run = ReturnType<typeof useMemberChange>;

interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  name: string;
}

const closeUnlessBusy = (run: Run | null, onClose: () => void) => (open: boolean) => (open || run?.isPending ? undefined : onClose());

/** Suspending: a pause, with what it means listed. */
export function SuspendDialog({ isOpen, onClose, name, address, run }: DialogProps & { address: string | null; run: Run }) {
  return (
    <ConsoleDialog
      isOpen={isOpen}
      onOpenChange={closeUnlessBusy(run, onClose)}
      title={m.suspendDialog.title(name)}
      lede={m.suspendDialog.lede}
      icon="pause-bars"
      tone="warning"
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={run.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="ink" isPending={run.isPending} pendingLabel={m.working} onPress={() => run.mutate({ kind: 'suspend' })}>
            {m.suspend}
          </FlowButton>
        </>
      }
    >
      <ConsolePoints items={m.suspendDialog.points(address)} />
    </ConsoleDialog>
  );
}

/** Removing someone: suspend instead, or delete after saying plainly that nothing is handed over. */
export function RemoveDialog({ isOpen, onClose, name, run, canSuspend }: DialogProps & { run: Run; canSuspend: boolean }) {
  const [step, setStep] = useState<'choose' | 'delete'>('choose');
  const [understood, setUnderstood] = useState(false);
  const close = () => {
    setStep('choose');
    setUnderstood(false);
    onClose();
  };
  if (step === 'choose')
    return (
      <ConsoleDialog
        isOpen={isOpen}
        onOpenChange={closeUnlessBusy(run, close)}
        role="dialog"
        size="lg"
        icon="trash"
        tone="danger"
        title={m.remove.title(name)}
        lede={m.remove.lede}
        closeLabel={m.close}
        actions={
          <FlowButton variant="quiet" onPress={close} isDisabled={run.isPending}>
            {m.cancel}
          </FlowButton>
        }
      >
        <div className="user-choices">
          <RemoveChoice icon="pause-bars" tone="warning" title={m.remove.suspendInstead} detail={m.remove.suspendInsteadDetail} isDisabled={!canSuspend || run.isPending} onPress={() => run.mutate({ kind: 'suspend' })} />
          <RemoveChoice icon="trash" tone="danger" title={m.remove.delete} detail={m.remove.deleteDetail} isDisabled={run.isPending} onPress={() => setStep('delete')} />
        </div>
      </ConsoleDialog>
    );
  return (
    <ConsoleDialog
      isOpen={isOpen}
      onOpenChange={closeUnlessBusy(run, close)}
      size="lg"
      icon="trash"
      tone="danger"
      title={m.remove.handoverTitle(name)}
      lede={m.remove.handoverLede}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={() => setStep('choose')} isDisabled={run.isPending}>
            {m.back}
          </FlowButton>
          <FlowButton variant="danger" isDisabled={!understood} isPending={run.isPending} pendingLabel={m.working} onPress={() => run.mutate({ kind: 'delete' })}>
            {m.remove.confirm(name)}
          </FlowButton>
        </>
      }
    >
      <FlowNotice tone="info">{m.remove.handoverLater}</FlowNotice>
      <FlowCheckbox isSelected={understood} onChange={setUnderstood}>
        {m.remove.understand(name)}
      </FlowCheckbox>
    </ConsoleDialog>
  );
}

/** Withdrawing an invitation someone has not used. */
export function CancelInviteDialog({ isOpen, onClose, name, run }: DialogProps & { run: Run }) {
  return (
    <ConsoleDialog
      isOpen={isOpen}
      onOpenChange={closeUnlessBusy(run, onClose)}
      icon="trash"
      tone="danger"
      closeLabel={m.close}
      title={m.cancelInviteTitle(name)}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={run.isPending}>
            {m.back}
          </FlowButton>
          <FlowButton variant="danger" isPending={run.isPending} pendingLabel={m.working} onPress={() => run.mutate({ kind: 'cancelInvite' })}>
            {m.cancelInvite}
          </FlowButton>
        </>
      }
    >
      <p>{m.cancelInviteBody}</p>
    </ConsoleDialog>
  );
}

const strengthOf = (password: string) => [password.length >= 8, /[A-Z]/.test(password), /[a-z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length;
const BARS = [0, 1, 1, 2, 3, 4] as const;

const resetFailureOf = (error: unknown, name: string) => {
  if (isApiError(error) && error.code === 'MEMBER_INVITE_PENDING') return m.whyNot.resetInvited(name);
  return failureOf(error);
};

interface ResetPasswordDialogProps extends DialogProps {
  session: AdminSession;
  memberId: string;
  tenantId: string;
}

/** Resetting someone's password: generated or typed, then shown once with Copy and, for a generated one, Email it to them. */
export function ResetPasswordDialog({ isOpen, onClose, name, session, memberId, tenantId }: ResetPasswordDialogProps) {
  const r = m.reset;
  const api = session.admin.tenants.members;
  const refresh = useRefreshUsers(tenantId);
  const [mode, setMode] = useState<'generate' | 'set'>('generate');
  const [password, setPassword] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [change, setChange] = useState(true);
  const [signOut, setSignOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // The new password lives only here: the mutation's result, which React Query keeps, never carries it.
  const [shown, setShown] = useState('');
  const Name = name.charAt(0).toUpperCase() + name.slice(1);
  const reset = useMutation({
    mutationFn: async () => {
      const { password: generated, ...rest } = await api.resetPassword(memberId, mode === 'set' ? { mode, password, requireChangeAtNextSignIn: change, signOutEverywhere: signOut } : { mode, requireChangeAtNextSignIn: change, signOutEverywhere: signOut });
      setShown(generated ?? password);
      return rest;
    },
    onSuccess: () => {
      setRevealed(mode === 'generate');
      void refresh();
    },
    onError: (failure) => setNotice(resetFailureOf(failure, Name)),
  });
  const email = useMutation({
    mutationFn: (resetId: string) => api.emailPassword(memberId, resetId, { sendTo: 'personal_email' }),
    onSuccess: () => {
      notify(r.emailed(Name));
      close();
    },
    onError: (failure) => {
      if (isApiError(failure) && failure.code === 'VALIDATION_ERROR') setNotice(r.noPersonalEmail(Name));
      else if (isApiError(failure) && failure.code === 'INVALID_TOKEN') setNotice(r.emailExpired);
      else setNotice(failureOf(failure));
    },
  });
  const close = () => {
    setMode('generate');
    setPassword('');
    setShown('');
    setRevealed(false);
    setChange(true);
    setSignOut(false);
    setError(null);
    setNotice(null);
    setCopied(false);
    reset.reset();
    email.reset();
    onClose();
  };
  const busy = reset.isPending || email.isPending;
  const done = reset.data;
  const score = strengthOf(password);
  const submit = () => {
    if (busy) return;
    if (mode === 'set' && score < 5) {
      setError(r.tooWeak);
      return;
    }
    setError(null);
    setNotice(null);
    reset.mutate();
  };
  const copy = () => {
    const failed = () => setNotice(r.copyFailed);
    if (!navigator.clipboard) return failed();
    void navigator.clipboard.writeText(shown).then(() => setCopied(true), failed);
  };

  return (
    <ConsoleDialog
      isOpen={isOpen}
      onOpenChange={(open) => (open || busy ? undefined : close())}
      role="dialog"
      titleSize="md"
      title={r.title(name)}
      lede={r.lede}
      closeLabel={m.close}
      actions={
        done ? (
          <>
            {done.resetId ? (
              <FlowButton variant="quiet" icon="mail" onPress={() => done.resetId && email.mutate(done.resetId)} isPending={email.isPending} pendingLabel={m.working}>
                {r.emailIt}
              </FlowButton>
            ) : null}
            <FlowButton variant="primary" onPress={close} isDisabled={email.isPending}>
              {m.done}
            </FlowButton>
          </>
        ) : (
          <>
            <FlowButton variant="quiet" onPress={close} isDisabled={busy}>
              {m.cancel}
            </FlowButton>
            <FlowButton variant="primary" onPress={submit} isPending={reset.isPending} pendingLabel={m.working}>
              {m.resetPassword}
            </FlowButton>
          </>
        )
      }
    >
      {done ? (
        <>
          <div className="user-password">
            <span className="user-password__label">{r.password}</span>
            <span className="user-password__value" data-sensitive>
              {revealed ? shown : '•'.repeat(Math.max(10, shown.length))}
            </span>
            <FlowButton variant="round" aria-label={revealed ? r.hidePassword : r.showPassword} onPress={() => setRevealed(!revealed)}>
              <FlowIcon name={revealed ? 'eye-off' : 'eye'} />
            </FlowButton>
            <FlowButton variant="quiet" size="small" icon="copy" onPress={copy}>
              {copied ? r.copied : r.copy}
            </FlowButton>
          </div>
          <p className="user-effect">{r.doneNote(Name, done.requireChangeAtNextSignIn, done.revokedSessions !== undefined)}</p>
          {notice ? <FlowNotice tone="danger">{notice}</FlowNotice> : null}
        </>
      ) : (
        <>
          <ChoiceGroup label={r.password} value={mode} onChange={(next) => {
              setMode(next);
              setError(null);
              setNotice(null);
            }} isDisabled={busy}>
            <Choice value="generate" detail={r.generateDetail} tag={r.recommended}>
              {r.generate}
            </Choice>
            <Choice value="set" detail={r.ownDetail}>
              {r.own}
            </Choice>
          </ChoiceGroup>
          {mode === 'set' ? (
            <div className="user-password-field">
              <FlowPasswordField
                label={r.password}
                value={password}
                onChange={(next) => {
                  setPassword(next);
                  setError(null);
                  setNotice(null);
                }}
                showText={r.show}
                hideText={r.hide}
                showLabel={r.showPassword}
                hideLabel={r.hidePassword}
                autoComplete="new-password"
                error={error ?? undefined}
                help={password ? undefined : r.hint}
                isDisabled={busy}
              />
              {password && !error ? <PasswordStrength score={BARS[score] ?? 0}>{r.strength(score, password.length)}</PasswordStrength> : null}
            </div>
          ) : null}
          <ul className="ws-console-switches">
            <li>
              <span className="ws-console-person__text">
                <span>{r.askChange}</span>
              </span>
              <FlowSwitch label={r.askChange} isSelected={change} onChange={setChange} isDisabled={busy} />
            </li>
            <li>
              <span className="ws-console-person__text">
                <span>{r.signOut}</span>
                <span className="ws-console-person__sub">{r.signOutDetail}</span>
              </span>
              <FlowSwitch label={r.signOut} isSelected={signOut} onChange={setSignOut} isDisabled={busy} />
            </li>
          </ul>
          {notice ? <FlowNotice tone="danger">{notice}</FlowNotice> : null}
        </>
      )}
    </ConsoleDialog>
  );
}

/** Signing someone out on every device, confirmed first. */
export function SignOutDialog({ isOpen, onClose, name, run }: DialogProps & { run: Run }) {
  return (
    <ConsoleDialog
      isOpen={isOpen}
      onOpenChange={closeUnlessBusy(run, onClose)}
      icon="sign-out"
      tone="warning"
      closeLabel={m.close}
      title={m.signOutDialog.title(name)}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={run.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="ink" isPending={run.isPending} pendingLabel={m.working} onPress={() => run.mutate({ kind: 'signOut' })}>
            {m.signOut}
          </FlowButton>
        </>
      }
    >
      <p>{m.signOutDialog.body}</p>
    </ConsoleDialog>
  );
}

/** Bringing back deleted mail and files, as designed; not in the API yet. */
export function RestoreDataDialog({ isOpen, onClose, name }: DialogProps) {
  return (
    <ConsoleDialog
      isOpen={isOpen}
      onOpenChange={(open) => (open ? undefined : onClose())}
      role="dialog"
      titleSize="md"
      title={m.restoreData.title(name)}
      lede={m.restoreData.lede}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="primary" isDisabled>
            {u.restore}
          </FlowButton>
        </>
      }
    >
      <FlowNotice tone="info">{m.restoreData.later}</FlowNotice>
    </ConsoleDialog>
  );
}

/** One way to remove someone, drawn as a tinted row: a tile in its tone, what it does, and a chevron. */
function RemoveChoice({ icon, tone, title, detail, isDisabled, onPress }: { icon: FlowIconName; tone: 'warning' | 'danger'; title: string; detail: string; isDisabled?: boolean; onPress: () => void }) {
  return (
    <FlowButton variant="field" isDisabled={isDisabled} onPress={onPress}>
      <span className="ws-console-dialog__glyph" data-tone={tone} aria-hidden="true">
        <FlowIcon name={icon} />
      </span>
      <span className="ws-console-person__text">
        <span className="user-choice__title">{title}</span>
        <span className="ws-console-person__sub">{detail}</span>
      </span>
      <span className="user-choice__chevron">
        <FlowIcon name="chevron-forward" />
      </span>
    </FlowButton>
  );
}
