import type { MemberStatus, Profile, WorkspaceMember } from '@yahel/api-client';
import { personWords as w } from './messages';
import type { MovingPerson } from '../../shared/move-people';

/** A member as Admin shows them: the signed-in administrator from their own profile, everyone else from the person the membership carries. */
export interface Person {
  member: WorkspaceMember;
  isYou: boolean;
  name: string | null;
  /** What a sentence or a button calls them: their first name, or null when all we know is an address. */
  firstName: string | null;
  email: string | null;
  initials: string | null;
  photo: string | null;
}

/** A guest who never gave a name is known by their email, which reads badly in a sentence. */
export const isAddress = (text: string) => text.includes('@');

const initialsOf = (firstName: string | null | undefined, lastName: string | null | undefined) =>
  [firstName, lastName]
    .map((part) => part?.trim()[0])
    .filter(Boolean)
    .join('')
    .toUpperCase();

export const personOf = (member: WorkspaceMember, me: Profile | null): Person => {
  const isYou = !!me && member.globalIdentityId === me.id;
  const known = isYou && me ? { displayName: me.displayName, firstName: me.firstName, lastName: me.lastName, email: me.email, photoUrl: me.photo?.urls?.thumbnail ?? me.photo?.url ?? null } : member.person;
  const name = known?.displayName?.trim() || [known?.firstName, known?.lastName].filter(Boolean).join(' ') || known?.email || null;
  const initials = initialsOf(known?.firstName, known?.lastName) || name?.[0]?.toUpperCase() || null;
  const firstName = known?.firstName?.trim() || (name && !isAddress(name) ? (name.split(' ')[0] ?? null) : null);
  return { member, isYou, name, firstName, email: known?.email ?? null, initials, photo: known?.photoUrl ?? null };
};

export const nameOf = (person: Person) => person.name ?? w.unnamed;

/**
 * A `mailto:` link (RFC 6068) with each address encoded, so an address can't add headers of its own. Several people go
 * in Bcc, so none of them sees the others' addresses.
 */
export const mailtoOf = (addresses: readonly (string | null | undefined)[]) => {
  const list = addresses.filter((one): one is string => !!one).map(encodeURIComponent);
  if (!list.length) return null;
  return list.length === 1 ? `mailto:${list[0]}` : `mailto:?bcc=${list.join(',')}`;
};

/** Guests are kept in the Guests unit: nobody moves them out, or anyone else in. */
export const isGuest = ({ member }: Person) => member.type === 'guest' || member.role === 'GUEST';

/** A person as the move confirmation names them. */
export const movingOf = (person: Person): MovingPerson => {
  const name = nameOf(person);
  return { id: person.member._id, name, firstName: person.name?.split(' ')[0] ?? name };
};

export type StatusFilter = 'all' | Exclude<MemberStatus, 'removed'>;
export const statusFilters: readonly StatusFilter[] = ['all', 'active', 'invited', 'suspended'];

const day = (date: Date) => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
/** A 24-hour time as the boards write it: "9:41". */
const time = (date: Date) => `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
const DAY = 86_400_000;
const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** A date as a person reads it, in their own time zone: "Today, 9:41", "Yesterday", "3 days ago", then "3 Nov 2026". */
export const whenOf = (value: string | null | undefined, now = new Date()) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const days = Math.round((midnight(now) - midnight(date)) / DAY);
  if (days <= 0) return w.today(time(date));
  if (days === 1) return w.yesterday;
  if (days < 7) return w.daysAgo(days);
  return day(date);
};

/** A day as the boards write it in a list: "12 Oct", with the year only when it isn't this one. */
export const shortDayOf = (value: string | null | undefined, now = new Date()) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) }).format(date);
};

export const dayOf = (value: string | null | undefined) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : day(date);
};

export const statusTone = { active: 'success', invited: 'info', suspended: 'warning', removed: 'neutral' } as const;
export const statusIcon = { active: 'check-circle', invited: 'mail', suspended: 'pause', removed: 'close' } as const;
