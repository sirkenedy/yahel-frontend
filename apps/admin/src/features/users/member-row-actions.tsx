import { RowActions } from '@yahel/ui';
import type { ConsoleMenuItem, RowQuickAction } from '@yahel/ui';
import { useEffect, useRef } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import type { Unit } from '../../shared/units';
import { GuestRemoveDialog } from './guest-remove-dialog';
import { guestEmailOf } from './guests';
import { guestsMessages, memberRowMessages } from './messages';
import { isGuest, mailtoOf, nameOf } from './people';
import type { Person } from './people';
import { guardOf, lockOf, useMemberChange } from './user-actions';
import { CancelInviteDialog, DeleteUserDialog, ResetPasswordDialog, SignOutDialog, SuspendDialog } from './user-dialogs';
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
export interface MemberRowActionsProps {
  person: Person;
  /**
   * Everyone on the list, once all of it is loaded, so the last administrator is kept from being suspended or removed,
   * as on their page. Left out while pages remain: yourself and the owner are still kept, and the server refuses the rest.
   */
  everyone?: readonly Person[];
  /** Change unit waits for the units, as the person page's unit chip does. */
  unitsReady?: boolean;
  onAction: (action: MemberRowAction) => void;
}

export function MemberRowActions({ person, everyone, unitsReady = true, onAction }: MemberRowActionsProps) {
  const name = nameOf(person);
  const guest = isGuest(person);
  const { status } = person.member;
  const invited = status === 'invited';
  const mailto = mailtoOf([mailOf(person)]);
  // Password and sign-in actions are guarded as on the person page (`guardOf`); suspend, restore and remove by `lockOf`.
  const guard = guardOf(person);
  const first = name.split(' ')[0] ?? name;
  const lock = everyone ? lockOf(person, everyone, first) : person.isYou || person.member.role === 'OWNER' ? lockOf(person, [], first) : null;
  const off = (reason: string | null) => (reason ? { isDisabled: true, detail: reason } : {});
  const quick: (RowQuickAction & { menuLabel: string })[] = [
    invited ? { id: 'resend', label: g.resend(name), menuLabel: g.resendItem, icon: 'mail' } : { id: 'reset', label: g.reset(name), menuLabel: g.resetItem, icon: 'key', isDisabled: !!guard, reason: guard },
    { id: 'email', label: g.email(name), menuLabel: g.emailItem, icon: 'envelope', href: mailto ?? undefined, isDisabled: !mailto },
  ];
  const items: ConsoleMenuItem[] = [
    { id: 'groups', label: g.groups, icon: 'people-outline' },
    ...(guest ? [] : [{ id: 'unit', label: u.unit, icon: 'folder-move' as const, ...(unitsReady ? {} : { isDisabled: true, detail: u.unitsLoading }) }]),
    ...(status === 'active' ? [{ id: 'signOut', label: g.signOut, icon: 'sign-out' as const, ...off(guard) }] : []),
    // Suspend is there for someone invited too, but off: only someone active can be suspended.
    ...(status === 'suspended'
      ? [{ id: 'restore', label: g.restore, icon: 'check-circle' as const, ...off(lock) }]
      : [{ id: 'suspend', label: g.suspend, icon: 'pause-bars' as const, ...(invited ? { isDisabled: true, detail: g.notYetActive } : off(lock)) }]),
    invited ? { id: 'cancelInvite', label: g.cancelInvite, icon: 'trash', tone: 'danger', ...off(lock) } : { id: 'remove', label: guest ? g.remove : u.remove, icon: 'trash', tone: 'danger', ...off(lock) },
  ];
  // Send email from the menu opens the mail app, as the icon's link does.
  const act = (id: string) => (id === 'email' && mailto ? window.location.assign(mailto) : onAction(id as MemberRowAction));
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
        <DeleteUserDialog onClose={onClose} name={short} person={person} context={{ session, tenantId, slot, memberId, name: short }} />
      );
    default:
      return null;
  }
}
