import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { SecurityEventSecured } from '@yahel/api-client';
import { AccountChecks, AccountDialog } from '@yahel/ui';
import { useNavigate } from '@tanstack/react-router';
import { say } from '../../toasts';
import { useGuardedChange } from '../confirm';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { failureText } from '../page';
import { refreshSecurity, summaryQuery } from '../queries';
import { isTooMany } from '../security';
import type { EventDevice } from './events';
import { eventsMessages as e } from './messages';

const s = e.secure;

/** What "No, secure …" answers about: a device to sign out, or an event, whose device decides what is signed out. */
export type SecureSubject = { kind: 'device'; name: string } | { kind: 'event'; device: EventDevice; name: string; undo: string | null };

/** The dialog's points: what is signed out, what is taken back, and what the person does next. */
export function securePoints(subject: SecureSubject, passwordless: boolean) {
  const undo = subject.kind === 'event' ? subject.undo : null;
  if (subject.kind === 'event' && subject.device === 'this') return passwordless ? s.thisDevicePointsNoPassword(undo ?? s.undoNothing) : s.thisDevicePoints(undo ?? s.undoNothing);
  const [signOut, ...after] = passwordless ? s.otherDeviceNoPassword(subject.name) : s.otherDevice(subject.name);
  return [signOut!, ...(undo ? [s.otherDeviceUndo(undo)] : []), ...after];
}

/** What is said once secured, on the way to the password (or the passkeys, for an account without one). */
export function securedText(subject: SecureSubject, passwordless: boolean, kept: readonly string[]) {
  const where = subject.kind === 'device' || subject.device === 'other' ? 'device' : subject.device === 'this' ? 'elsewhere' : 'gone';
  const said = {
    device: passwordless ? s.signedOutDeviceNoPassword(subject.name) : s.signedOutDevice(subject.name),
    elsewhere: passwordless ? s.signedOutElsewhereNoPassword : s.signedOutElsewhere,
    gone: passwordless ? s.checkPasskeys : s.changePassword,
  }[where];
  return kept.includes('passkey') ? `${said} ${s.keptPasskey}` : said;
}

/**
 * "No, secure my account" from a device, an event or the checkup, the same everywhere: after "Confirm it's you" it signs
 * the device out (a device) or secures from the event (`events.secure`), then goes to change the password, or to the
 * passkeys for an account without one, and says what was done. `subjectOf` describes the target once it settles.
 */
export function useSecureAccount(kind: SecureSubject['kind'], subjectOf: (target: string) => SecureSubject | null) {
  const { security, account, path } = useSecurity();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // The frame reads the summary; this only looks at it. Opening an event marks the summary out of date to be read when
  // next shown, not again as this part of the event's page appears.
  const summary = useQuery({ ...summaryQuery(security, account), refetchOnMount: false });
  const passwordless = summary.data?.password.set === false;
  const change = useGuardedChange<string, SecurityEventSecured | null>({
    change: 'secure-account',
    run: async (target) => (kind === 'device' ? (await security.devices.signOut(target), null) : security.events.secure(target)),
    onSuccess: async (result, target) => {
      // Back from "Confirm it's you" the change can finish before the page has read whether there is a password.
      const withoutPassword = (await queryClient.ensureQueryData(summaryQuery(security, account)).catch(() => null))?.password.set === false;
      const subject = subjectOf(target);
      say(subject ? securedText(subject, withoutPassword, result?.kept ?? []) : withoutPassword ? s.checkPasskeys : s.changePassword);
      void navigate({ href: path(withoutPassword ? 'passkeys' : 'password') });
      // Securing from an event also takes back what it reports: a passkey, a recovery contact, or (in the summary) an
      // authenticator or a 2-Step phone.
      void refreshSecurity(queryClient, account, kind === 'event' ? ['devices', 'passkeys', 'recovery', { event: target }] : ['devices']);
    },
  });
  return { ...change, passwordless, failure: failureText(change.error, isTooMany) };
}

export interface SecureAccountDialogProps {
  isOpen: boolean;
  onClose: () => void;
  subject: SecureSubject;
  passwordless: boolean;
  isPending: boolean;
  error: string | null;
  onConfirm: () => void;
}

/** "Let’s secure your account" (boards 37 and 66): what will happen, for another device or for this one. */
export function SecureAccountDialog({ isOpen, onClose, subject, passwordless, isPending, error, onConfirm }: SecureAccountDialogProps) {
  const here = subject.kind === 'event' && subject.device === 'this';
  return (
    <AccountDialog
      isOpen={isOpen}
      onClose={onClose}
      tone="primary"
      title={s.title}
      closeLabel={m.close}
      cancelLabel={m.cancel}
      confirmLabel={here ? s.continue : s.confirm}
      pendingLabel={s.pending}
      isPending={isPending}
      error={error}
      retryLabel={m.tryAgain}
      onConfirm={onConfirm}
    >
      {here ? <p>{s.thisDevice}</p> : null}
      <AccountChecks items={securePoints(subject, passwordless)} />
    </AccountDialog>
  );
}
