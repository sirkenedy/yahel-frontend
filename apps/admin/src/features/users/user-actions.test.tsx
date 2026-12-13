import { describe, expect, it } from 'vitest';
import { actionMessages as m, bulkMessages } from './messages';
import { personOf } from './people';
import { admin, invited, me, member, owner } from './test-session';
import { failureOf, guardOf, lockOf } from './user-actions';
import { ApiError } from '@yahel/api-client';

const user = member({ _id: 'm-5', globalIdentityId: 'g-5' });
const everyone = [owner, admin, invited, user].map((one) => personOf(one, me));
const at = (id: string) => everyone.find((person) => person.member._id === id)!;

describe('lockOf', () => {
  it('finds why a person cannot be changed', () => {
    expect(lockOf(at('m-me'), everyone, 'Amara')).toBe(m.why.owner);
    expect(lockOf(personOf(admin, { ...me, id: 'g-3' }), everyone, 'x')).toBe(m.why.you);
    const alone = [personOf(member({ _id: 'm-9', globalIdentityId: 'g-9', role: 'ADMIN' }), me)];
    expect(lockOf(alone[0]!, alone, 'Kofi')).toBe(m.why.lastAdmin('Kofi'));
    expect(lockOf(at('m-5'), everyone, 'x')).toBeNull();
  });
});

describe('guardOf', () => {
  it('keeps your own and the owner’s password and sign-ins out of reach', () => {
    expect(guardOf(at('m-me'))).toBe(m.whyNot.you);
    expect(guardOf(personOf(owner, { ...me, id: 'g-other' }))).toBe(m.whyNot.owner);
    expect(guardOf(at('m-5'))).toBeNull();
  });
});

describe('failureOf', () => {
  it('says what went wrong without server details', () => {
    expect(failureOf(new ApiError({ status: 409, code: 'SEAT_LIMIT_REACHED', message: 'x' }))).toBe(m.failed.seats);
    expect(failureOf(new ApiError({ status: 0, code: 'NETWORK', message: 'x' }))).toBe(m.failed.offline);
    expect(failureOf(new Error('boom'))).toBe(m.failed.server);
    expect(failureOf(new ApiError({ status: 403, code: 'MEMBER_OWNER_PROTECTED', message: 'x' }))).toBe(m.failed.owner);
    expect(failureOf(new ApiError({ status: 403, code: 'MEMBER_SELF_ACTION_FORBIDDEN', message: 'x' }))).toBe(m.failed.you);
    // While the list is still loading pages, the row can't tell the last administrator; the server says so.
    expect(failureOf(new ApiError({ status: 409, code: 'LAST_SUPER_ADMIN', message: 'x' }))).toBe(bulkMessages.why.LAST_SUPER_ADMIN);
    expect(failureOf(new ApiError({ status: 409, code: 'MEMBER_INVITE_PENDING', message: 'x' }))).toBe(m.failed.invitePending);
  });
});
