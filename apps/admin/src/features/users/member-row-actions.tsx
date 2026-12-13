import { RowActions } from '@yahel/ui';
import type { ConsoleMenuItem, RowQuickAction } from '@yahel/ui';
import { useEffect, useRef } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import type { Unit } from '../../shared/units';
import { GuestRemoveDialog } from './guest-remove-dialog';
import { guestEmailOf } from './guests';
import { guestsMessages, memberRowMessages } from './messages';
import { isGuest, nameOf } from './people';
import type { Person } from './people';
import { guardOf, useMemberChange } from './user-actions';
import { CancelInviteDialog, RemoveDialog, ResetPasswordDialog, SignOutDialog, SuspendDialog } from './user-dialogs';
import { GroupsPanel } from './user-groups';
import { UnitPanel } from './user-panels';

const g = guestsMessages.row;
const u = memberRowMessages;

export type MemberRowAction = 'reset' | 'resend' | 'email' | 'groups' | 'unit' | 'signOut' | 'suspend' | 'restore' | 'remove' | 'cancelInvite';

/** Where a person's mail goes from Send email: a guest's real email, anyone else's address. */
const mailOf = (person: Person) => (isGuest(person) ? guestEmailOf(person.member) : person.email);

/**
 * One person's actions, as boards 29 and 31 draw them: Reset password (or Resend invitation for someone invited) and
 * Send email on hover, and every action under ⋮: Add to groups, Change unit (not for guests), Sign out everywhere,
 * Suspend or Restore access, and Remove user, Remove guest or Cancel invitation. Yourself and the owner keep the
 * actions that would lock them out off, with why.
 */
export function MemberRowActions({ person, onAction }: { person: Person; onAction: (action: MemberRowAction) => void }) {
  const name = nameOf(person);
  const guest = isGuest(person);
  const { status } = person.member;
  const invited = status === 'invited';
  const email = mailOf(person);
  const guard = guardOf(person);
  const off = (on: boolean) => (guard && on ? { isDisabled: true, detail: guard } : {});
  const quick: (RowQuickAction & { menuLabel: string })[] = [
    invited ? { id: 'resend', label: g.resend(name), menuLabel: g.resendItem, icon: 'mail' } : { id: 'reset', label: g.reset(name), menuLabel: g.resetItem, icon: 'key', isDisabled: !!guard },
    { id: 'email', label: g.email(name), menuLabel: g.emailItem, icon: 'envelope', href: email ? `mailto:${email}` : undefined, isDisabled: !email },
  ];
  const items: ConsoleMenuItem[] = [
    { id: 'groups', label: g.groups, icon: 'people-outline' },
    ...(guest ? [] : [{ id: 'unit', label: u.unit, icon: 'folder-move' as const }]),
    ...(status === 'active' ? [{ id: 'signOut', label: g.signOut, icon: 'sign-out' as const, ...off(true) }] : []),
    // Suspend is there for someone invited too, but off: only someone active can be suspended.
    ...(status === 'suspended'
      ? [{ id: 'restore', label: g.restore, icon: 'check-circle' as const, ...off(true) }]
      : [{ id: 'suspend', label: g.suspend, icon: 'pause-bars' as const, ...(invited ? { isDisabled: true, detail: g.notYetActive } : off(true)) }]),
    invited ? { id: 'cancelInvite', label: g.cancelInvite, icon: 'trash', tone: 'danger', ...off(true) } : { id: 'remove', label: guest ? g.remove : u.remove, icon: 'trash', tone: 'danger', ...off(true) },
  ];
  // Send email from the menu opens the mail app, as the icon's link does.
  const act = (id: string) => (id === 'email' && email ? window.location.assign(`mailto:${email}`) : onAction(id as MemberRowAction));
  return <RowActions quick={quick} menuLabel={g.menu(name)} items={items} onAction={act} />;
}

export interface MemberRowDialogsProps {
  session: AdminSession;
  tenantId: string;
  slot: string;
  organisation: string;
  person: Person;
  action: MemberRowAction;
  /** For Change unit: every unit, and the people the tree counts. */
  units?: readonly Unit[];
  everyone?: readonly Person[];
  onClose: () => void;
}

/**
 * What a row action opens, on the list: the person page's own dialogs and panels, through the same member routes,
 * staying on the list afterwards. Resend and Restore access need no question, so they go at once.
 */
export function MemberRowDialogs({ session, tenantId, slot, organisation, person, action, units = [], everyone = [], onClose }: MemberRowDialogsProps) {
  const name = nameOf(person);
  const short = name.split(' ')[0] ?? name;
  const Short = short.charAt(0).toUpperCase() + short.slice(1);
  const guest = isGuest(person);
  const memberId = person.member._id;
  const run = useMemberChange({ session, tenantId, slot, memberId, name: short, stay: true }, onClose);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (action === 'resend') run.mutate({ kind: 'resend', guest: guest ? { email: guestEmailOf(person.member) } : undefined });
    else if (action === 'restore') run.mutate({ kind: 'reactivate' });
  }, [action, guest, person.member, run]);

  switch (action) {
    case 'reset':
      return <ResetPasswordDialog isOpen onClose={onClose} name={short} session={session} tenantId={tenantId} memberId={memberId} />;
    case 'groups':
      return <GroupsPanel onClose={onClose} name={short} Name={Short} isGuest={guest} session={session} tenantId={tenantId} memberId={memberId} />;
    case 'unit':
      return <UnitPanel isOpen onClose={onClose} name={short} person={person} units={units} everyone={everyone} run={run} />;
    case 'signOut':
      return <SignOutDialog isOpen onClose={onClose} name={short} run={run} />;
    case 'suspend':
      return <SuspendDialog isOpen onClose={onClose} name={short} address={person.email} run={run} />;
    case 'cancelInvite':
      return <CancelInviteDialog isOpen onClose={onClose} name={short} run={run} />;
    case 'remove':
      return guest ? (
        <GuestRemoveDialog name={name} count={1} organisation={organisation} isPending={run.isPending} onConfirm={() => run.mutate({ kind: 'delete' })} onCancel={onClose} />
      ) : (
        <RemoveDialog isOpen onClose={onClose} name={short} run={run} canSuspend={person.member.status === 'active'} />
      );
    default:
      return null;
  }
}
