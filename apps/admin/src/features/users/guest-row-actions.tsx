import { RowActions } from '@yahel/ui';
import type { ConsoleMenuItem, RowQuickAction } from '@yahel/ui';
import { useEffect, useRef } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { GuestRemoveDialog } from './guest-remove-dialog';
import { guestEmailOf } from './guests';
import { guestsMessages } from './messages';
import { nameOf } from './people';
import type { Person } from './people';
import { useMemberChange } from './user-actions';
import { CancelInviteDialog, ResetPasswordDialog, SignOutDialog, SuspendDialog } from './user-dialogs';
import { GroupsPanel } from './user-groups';

const r = guestsMessages.row;

export type GuestRowAction = 'reset' | 'resend' | 'email' | 'groups' | 'signOut' | 'suspend' | 'restore' | 'remove' | 'cancelInvite';

/** One guest's actions, as board 31 draws them: Resend invitation (or Reset password) and Send email on hover, every action under ⋮. */
export function GuestRowActions({ guest, onAction }: { guest: Person; onAction: (action: GuestRowAction) => void }) {
  // Send email from the menu opens the mail app, as the icon's link does.
  const act = (id: string) => (id === 'email' && email ? window.location.assign(`mailto:${email}`) : onAction(id as GuestRowAction));
  const name = nameOf(guest);
  const { status } = guest.member;
  const invited = status === 'invited';
  const email = guestEmailOf(guest.member);
  const quick: (RowQuickAction & { menuLabel: string })[] = [
    invited ? { id: 'resend', label: r.resend(name), menuLabel: r.resendItem, icon: 'mail' } : { id: 'reset', label: r.reset(name), menuLabel: r.resetItem, icon: 'key' },
    { id: 'email', label: r.email(name), menuLabel: r.emailItem, icon: 'envelope', href: email ? `mailto:${email}` : undefined, isDisabled: !email },
  ];
  const items: ConsoleMenuItem[] = [
    { id: 'groups', label: r.groups, icon: 'people-outline' },
    ...(status === 'active' ? [{ id: 'signOut', label: r.signOut, icon: 'sign-out' as const }] : []),
    // As board 31 draws it, Suspend is there for someone invited too, but off: only an active guest can be suspended.
    ...(status === 'suspended' ? [] : [{ id: 'suspend', label: r.suspend, icon: 'pause-bars' as const, isDisabled: invited, detail: invited ? r.notYetActive : undefined }]),
    ...(status === 'suspended' ? [{ id: 'restore', label: r.restore, icon: 'check-circle' as const }] : []),
    invited ? { id: 'cancelInvite', label: r.cancelInvite, icon: 'trash', tone: 'danger' } : { id: 'remove', label: r.remove, icon: 'trash', tone: 'danger' },
  ];
  return <RowActions quick={quick} menuLabel={r.menu(name)} items={items} onAction={act} />;
}

export interface GuestRowDialogsProps {
  session: AdminSession;
  tenantId: string;
  slot: string;
  organisation: string;
  guest: Person;
  action: GuestRowAction;
  onClose: () => void;
}

/**
 * What a row action opens, on the list: the person page's own dialogs and panels, through the same member routes, staying
 * on the list afterwards. Resend and Restore access need no question, so they go at once.
 */
export function GuestRowDialogs({ session, tenantId, slot, organisation, guest, action, onClose }: GuestRowDialogsProps) {
  const name = nameOf(guest);
  const short = name.split(' ')[0] ?? name;
  const Short = short.charAt(0).toUpperCase() + short.slice(1);
  const memberId = guest.member._id;
  const run = useMemberChange({ session, tenantId, slot, memberId, name: short, stay: true }, onClose);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (action === 'resend') run.mutate({ kind: 'resend', guest: { email: guestEmailOf(guest.member) } });
    else if (action === 'restore') run.mutate({ kind: 'reactivate' });
  }, [action, guest.member, run]);

  switch (action) {
    case 'reset':
      return <ResetPasswordDialog isOpen onClose={onClose} name={short} session={session} tenantId={tenantId} memberId={memberId} />;
    case 'groups':
      return <GroupsPanel onClose={onClose} name={short} Name={Short} isGuest session={session} tenantId={tenantId} memberId={memberId} />;
    case 'signOut':
      return <SignOutDialog isOpen onClose={onClose} name={short} run={run} />;
    case 'suspend':
      return <SuspendDialog isOpen onClose={onClose} name={short} address={guest.email} run={run} />;
    case 'cancelInvite':
      return <CancelInviteDialog isOpen onClose={onClose} name={short} run={run} />;
    case 'remove':
      return <GuestRemoveDialog name={name} count={1} organisation={organisation} isPending={run.isPending} onConfirm={() => run.mutate({ kind: 'delete' })} onCancel={onClose} />;
    default:
      return null;
  }
}
