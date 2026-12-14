import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { isApiError } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { actionMessages as m, bulkMessages } from './messages';
import type { Person } from './people';
import { GuestResendRefused } from './guests';
import { memberQuery } from './queries';
import { movedMessage } from '../../shared/move-people';
import type { MovingPerson } from '../../shared/move-people';
import type { Unit } from '../../shared/units';

/** Why an administrator may not reset `person`'s password, sign them out or change their address, or `null` when they may. */
export function guardOf(person: Person) {
  if (person.isYou) return m.whyNot.you;
  if (person.member.role === 'OWNER') return m.whyNot.owner;
  return null;
}

/** Why an administrator may not change `person`'s role or access, or `null` when they may. Shown beside the disabled controls. */
export function lockOf(person: Person, everyone: readonly Person[], name: string) {
  if (person.member.role === 'OWNER') return m.why.owner;
  if (person.isYou) return m.why.you;
  const admins = everyone.filter(({ member }) => member.status === 'active' && (member.role === 'OWNER' || member.role === 'ADMIN'));
  if (person.member.role === 'ADMIN' && admins.length <= 1) return m.why.lastAdmin(name);
  return null;
}

export const failureOf = (error: unknown) => {
  if (error instanceof GuestResendRefused) return m.failed.resendRefused[error.reason] ?? m.failed.server;
  if (!isApiError(error)) return m.failed.server;
  if (error.status === 0) return m.failed.offline;
  switch (error.code) {
    case 'FORBIDDEN':
      return m.failed.forbidden;
    case 'SEAT_LIMIT_REACHED':
      return m.failed.seats;
    case 'GUEST_LIMIT_REACHED':
      return m.failed.guests;
    case 'MEMBER_RESTORE_EXPIRED':
      return m.failed.expired;
    case 'MFA_REQUIRED':
      return m.failed.secondStep;
    case 'RESOURCE_NOT_FOUND':
      return m.failed.gone;
    case 'VALIDATION_ERROR':
      return m.failed.state;
    case 'MEMBER_SELF_ACTION_FORBIDDEN':
      return m.failed.you;
    case 'MEMBER_OWNER_PROTECTED':
      return m.failed.owner;
    case 'LAST_SUPER_ADMIN':
      return bulkMessages.why.LAST_SUPER_ADMIN;
    case 'MEMBER_NOT_MANAGED':
      return m.failed.notManaged;
    case 'MEMBER_INVITE_PENDING':
      return m.failed.invitePending;
    default:
      return m.failed.server;
  }
};

export type MemberChange =
  | { kind: 'role'; role: 'ADMIN' | 'MEMBER'; roleName: string }
  | { kind: 'suspend' }
  | { kind: 'reactivate' }
  | { kind: 'delete' }
  | { kind: 'restore' }
  /** A guest's invitation goes again through the invite route, to their real email. */
  | { kind: 'resend'; guest?: { email: string | null } }
  | { kind: 'cancelInvite' }
  | { kind: 'unit'; unit: Unit; person: MovingPerson }
  | { kind: 'signOut' }
  | { kind: 'askNew'; on: boolean };

export interface MemberChangeContext {
  session: AdminSession;
  tenantId: string;
  slot: string;
  memberId: string;
  name: string;
  /** From a list: after a delete or a cancelled invitation, stay on it rather than going back to Users. */
  stay?: boolean;
}

const said = (change: MemberChange, name: string) => {
  const done = m.done_;
  switch (change.kind) {
    case 'role':
      return change.role === 'MEMBER' ? done.noRole(name) : done.role(name, change.roleName);
    case 'suspend':
      return done.suspended(name);
    case 'reactivate':
      return done.reactivated(name);
    case 'delete':
      return done.deleted(name);
    case 'restore':
      return done.restored(name);
    case 'resend':
      return change.guest?.email ? done.inviteResent(change.guest.email) : done.resent(name);
    case 'cancelInvite':
      return done.cancelled(name);
    case 'unit':
      return movedMessage([change.person], change.unit);
    case 'signOut':
      return done.signedOut(name);
    case 'askNew':
      return done.askNew(name, change.on);
  }
};

/** Fetches the people lists, this person and their aliases again, without cancelling what is already on its way. */
export function useRefreshUsers(tenantId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ['users', tenantId] }, { cancelRefetch: false });
}

/** One change to one person, on the endpoints that exist: a toast says what happened, and the people lists are fetched again. */
export function useMemberChange({ session, tenantId, slot, memberId: id, name, stay = false }: MemberChangeContext, onDone?: () => void) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const api = session.admin.tenants.members;
  const refresh = useRefreshUsers(tenantId);

  return useMutation({
    mutationFn: async (change: MemberChange) => {
      switch (change.kind) {
        case 'role':
          return api.update(id, { role: change.role });
        case 'suspend':
          return api.suspend(id);
        case 'reactivate':
          return api.reactivate(id);
        case 'delete':
          return api.remove(id);
        case 'restore':
          return api.restore(id);
        case 'resend': {
          if (!change.guest) return api.resendInvite(id);
          if (!change.guest.email) throw new GuestResendRefused('no_email');
          const [answer] = (await api.guests.invite([{ email: change.guest.email }])).items;
          if (answer?.result === 'refused') throw new GuestResendRefused(answer.reason);
          if (answer?.result !== 'guest') throw new GuestResendRefused('external');
          return answer;
        }
        case 'cancelInvite':
          return api.cancelInvite(id);
        case 'unit':
          return api.changeUnit(id, change.unit._id);
        case 'signOut':
          return api.signOut(id);
        case 'askNew':
          return api.updateSecurity(id, { requirePasswordChange: change.on });
      }
    },
    onSuccess: async (_, change) => {
      onDone?.();
      const text = said(change, name);
      notify(text.charAt(0).toUpperCase() + text.slice(1));
      if ((change.kind === 'delete' || change.kind === 'cancelInvite') && !stay) {
        queryClient.removeQueries({ queryKey: memberQuery(session, tenantId, id).queryKey });
        await navigate({ to: '/u/$slot/users', params: { slot } });
      }
      await refresh();
    },
    onError: async (error) => {
      onDone?.();
      notify(failureOf(error), 'danger');
      await refresh();
    },
  });
}
