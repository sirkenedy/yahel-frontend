import { useMutation } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { useNavigate } from '@tanstack/react-router';
import { Choice, ChoiceGroup, ConsoleDialog, ConsoleIcon, ConsolePoints, FlowButton, FlowCheckbox, FlowIcon, FlowNotice, FlowPasswordField, FlowSwitch, PasswordStrength, StatusTag } from '@yahel/ui';
import type { PasswordStrengthScore } from '@yahel/ui';
import { useId, useState } from 'react';
import { notify } from '../../toast';
import { actionMessages as m, userMessages as u } from './messages';
import { isAddress, nameOf, whenOf } from './people';
import type { Person } from './people';
import { failureOf, useMemberChange, useRefreshUsers } from './user-actions';
import type { MemberChangeContext } from './user-actions';
import { PersonStatus } from './users-page';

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

/**
 * Deleting someone, in three steps as drawn: delete or archive (archive comes later), the acknowledgement (moving
 * their data comes later), then what happens next with Undo. It owns its change so that it stays open after the delete.
 */
export function DeleteUserDialog({ onClose, person, context }: { onClose: () => void; person: Person; context: MemberChangeContext }) {
  const navigate = useNavigate();
  const run = useMemberChange({ ...context, stay: true });
  const [step, setStep] = useState<'choose' | 'confirm' | 'deleted'>('choose');
  const [understood, setUnderstood] = useState(false);
  const archiveWhyId = useId();
  const moveWhyId = useId();
  const r = m.remove;
  const First = person.firstName && person.firstName.charAt(0).toUpperCase() + person.firstName.slice(1);
  const fullName = person.name && !isAddress(person.name) ? person.name : null;
  const added = whenOf(person.member.createdAt);
  const toUsers = () => {
    onClose();
    void navigate({ to: '/u/$slot/users', params: { slot: context.slot } });
  };
  const close = step === 'deleted' ? toUsers : onClose;
  const [cannotSignIn, deletedAfter, moveFirst] = r.deletePoints(First);
  const [signedOut, restoreWithin, nothingMoved] = r.nextPoints(First);
  const actions =
    step === 'choose' ? null : step === 'confirm' ? (
      <>
        <span className="user-delete__ack">
          <FlowCheckbox isSelected={understood} onChange={setUnderstood}>
            {r.understand(First)}
          </FlowCheckbox>
        </span>
        <span className="user-delete__buttons">
          <FlowButton
            variant="quiet"
            onPress={() => {
              setUnderstood(false);
              setStep('choose');
            }}
            isDisabled={run.isPending}
          >
            {m.back}
          </FlowButton>
          <FlowButton variant="danger" isDisabled={!understood} isPending={run.isPending} pendingLabel={m.working} onPress={() => run.mutate({ kind: 'delete' }, { onSuccess: () => setStep('deleted') })}>
            <span className="user-delete__label">{r.confirm(First)}</span>
          </FlowButton>
        </span>
      </>
    ) : (
      <>
        <FlowButton variant="quiet" isPending={run.isPending} pendingLabel={m.working} onPress={() => run.mutate({ kind: 'restore' }, { onSuccess: onClose })}>
          <ConsoleIcon name="undo-back" />
          {r.undo}
        </FlowButton>
        <FlowButton variant="primary" onPress={toUsers} isDisabled={run.isPending}>
          {r.done}
        </FlowButton>
      </>
    );

  return (
    <ConsoleDialog
      isOpen
      onOpenChange={closeUnlessBusy(run, close)}
      role="dialog"
      size="xl"
      initials={person.initials ?? undefined}
      title={nameOf(person)}
      lede={person.email}
      meta={
        <>
          {step === 'deleted' ? <StatusTag tone="danger">{r.deleting}</StatusTag> : <PersonStatus person={person} />}
          {added ? r.added(added) : null}
        </>
      }
      closeLabel={m.close}
      actions={actions}
    >
      {step === 'choose' ? (
        <div className="user-delete__options">
          <section className="user-delete__option" aria-label={r.delete}>
            <h3 className="user-delete__title">
              <ConsoleIcon name="trash" />
              {r.delete}
            </h3>
            <ConsolePoints
              items={[
                { text: cannotSignIn, icon: 'warning', tone: 'danger' },
                { text: deletedAfter, icon: 'clock', tone: 'danger' },
                { text: moveFirst, icon: 'undo-back', tone: 'neutral' },
              ]}
            />
            <FlowButton variant="destructive" onPress={() => setStep('confirm')}>
              {r.continue}
            </FlowButton>
          </section>
          <section className="user-delete__option" data-kind="archive" aria-label={r.archive}>
            <h3 className="user-delete__title">
              <ConsoleIcon name="archive" />
              {r.archive}
              <span className="user-delete__badges">
                <span className="user-delete__badge">{r.costsLess}</span>
                <span className="user-delete__badge" data-tone="soon">
                  {r.soon}
                </span>
              </span>
            </h3>
            <ConsolePoints items={r.archivePoints(First).map((text) => ({ text, icon: 'check' as const, tone: 'success' as const }))} />
            <FlowButton variant="ink" aria-disabled="true" aria-describedby={archiveWhyId}>
              {r.archive}
            </FlowButton>
            <span id={archiveWhyId} className="ws-console-hidden">
              {r.archiveWhy}
            </span>
          </section>
        </div>
      ) : step === 'confirm' ? (
        <div className="user-delete__panel">
          <div className="user-delete__move">
            <span className="ws-console-person__text">
              <span className="user-delete__move-title">
                {r.move}
                <span className="user-delete__badge" data-tone="soon">
                  {r.soon}
                </span>
              </span>
              <span className="ws-console-person__sub">{r.moveDetail}</span>
            </span>
            <FlowSwitch label={r.move} isSelected={false} isDisabled describedBy={moveWhyId} />
            <span id={moveWhyId} className="ws-console-hidden">
              {r.moveWhy}
            </span>
          </div>
        </div>
      ) : (
        <div className="user-delete__panel">
          <p className="user-delete__banner">
            <ConsoleIcon name="clock" />
            {r.beingDeleted(fullName)}
          </p>
          <h3 className="user-delete__next">{r.next}</h3>
          <ConsolePoints
            items={[
              { text: signedOut, icon: 'warning', tone: 'neutral' },
              { text: restoreWithin, icon: 'clock', tone: 'neutral' },
              { text: nothingMoved, icon: 'info', tone: 'neutral' },
            ]}
          />
        </div>
      )}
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

// The backend's rule for a password, the same as the accounts app's: 8 to 128 characters of any kind. The meter rates length only.
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;
const strengthOf = (password: string): PasswordStrengthScore => {
  if (password === '') return 0;
  if (password.length < MIN_PASSWORD) return 1;
  if (password.length < 12) return 2;
  return password.length < 14 ? 3 : 4;
};
const passwordProblemOf = (password: string) => {
  if (password.length < MIN_PASSWORD) return m.reset.tooShort;
  return password.length > MAX_PASSWORD ? m.reset.tooLong : null;
};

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
    const problem = mode === 'set' ? passwordProblemOf(password) : null;
    if (problem) {
      setError(problem);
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
              {password && !error ? <PasswordStrength score={score}>{r.strength(score, password.length)}</PasswordStrength> : null}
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
