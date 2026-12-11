import type { ResourceBooker, ResourceBookerInput } from '@yahel/api-client';
import type { BookersRefusal } from './failures';

/** Who inside the organisation can book a resource, as the card shows it: everyone, the chosen groups, or no one yet. */
export type BookingAccess = 'everyone' | 'selected' | 'no_one';

/** Someone outside the organisation who may book a resource: one person's address, or everyone at a domain. */
export interface OutsideBooker {
  kind: 'person' | 'domain';
  value: string;
}

const isOutside = (booker: ResourceBooker) => booker.type === 'person' || booker.type === 'domain';

export const accessOf = (bookers: readonly ResourceBooker[]): BookingAccess =>
  bookers.some((one) => one.type === 'organisation') ? 'everyone' : bookers.some((one) => one.type === 'group') ? 'selected' : 'no_one';

export const groupIdsOf = (bookers: readonly ResourceBooker[]) => bookers.flatMap((one) => (one.type === 'group' && one.group ? [one.group._id] : []));

export const outsideOf = (bookers: readonly ResourceBooker[]): OutsideBooker[] =>
  bookers.flatMap((one): OutsideBooker[] => (one.type === 'person' && one.email ? [{ kind: 'person', value: one.email }] : one.type === 'domain' && one.domain ? [{ kind: 'domain', value: one.domain }] : []));

/** The list as it is sent: a group by its id. */
export const inputsOf = (bookers: readonly ResourceBooker[]): ResourceBookerInput[] =>
  bookers.map((one): ResourceBookerInput => {
    switch (one.type) {
      case 'group':
        return { type: 'group', group: one.group?._id };
      case 'person':
        return { type: 'person', email: one.email };
      case 'domain':
        return { type: 'domain', domain: one.domain };
      default:
        return { type: 'organisation' };
    }
  });

/** The whole list with who inside can book replaced (everyone, some groups, or no one); outside bookers stay. */
export const withInside = (bookers: readonly ResourceBooker[], inside: readonly ResourceBooker[]): ResourceBooker[] => [...inside, ...bookers.filter(isOutside)];

export const everyoneInside: ResourceBooker = { type: 'organisation' };

export const groupBooker = (group: { _id: string; name: string; email: string }): ResourceBooker => ({ type: 'group', group: { _id: group._id, name: group.name, email: group.email } });

/** The whole list with outside people and domains added. */
export const withOutside = (bookers: readonly ResourceBooker[], added: readonly OutsideBooker[]): ResourceBooker[] => [
  ...bookers,
  ...added.map((one): ResourceBooker => (one.kind === 'person' ? { type: 'person', email: one.value } : { type: 'domain', domain: one.value })),
];

/** The whole list without the given outside addresses and domains. */
export const withoutOutside = (bookers: readonly ResourceBooker[], values: readonly string[]): ResourceBooker[] =>
  bookers.filter((one) => !isOutside(one) || !values.includes((one.type === 'person' ? one.email : one.domain) ?? ''));

/** The whole list without what the server refused: the named outside entries and the groups it no longer has. */
export const withoutRefused = (bookers: readonly ResourceBooker[], refusal: BookersRefusal): ResourceBooker[] =>
  bookers.filter((one) =>
    one.type === 'group' ? !refusal.groups.includes(one.group?._id ?? '') : !isOutside(one) || !refusal.entries.some((entry) => entry.value === ((one.type === 'person' ? one.email : one.domain) ?? '').toLowerCase()),
  );
