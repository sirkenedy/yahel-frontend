import { ApiError } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { inviteFailureOf } from './guest-failures';
import { checkAddress, outcomeOf, withAddresses } from './guests';
import { guestsMessages as m } from './messages';

describe('guests', () => {
  it('checks an address before sending: incomplete, on the organisation’s domains or under one, or fine', () => {
    const own = ['northwind.example'];
    expect(checkAddress('ola', own)).toEqual({ kind: 'format' });
    expect(checkAddress('ola@client', own)).toEqual({ kind: 'format' });
    expect(checkAddress('tunde@northwind.example', own)).toEqual({ kind: 'own', domain: 'northwind.example' });
    expect(checkAddress('zara@lagos.northwind.example', own)).toEqual({ kind: 'own', domain: 'lagos.northwind.example' });
    expect(checkAddress('ada@notnorthwind.example', own)).toBeNull();
    expect(checkAddress('ada@client.example', [])).toBeNull();
  });

  it('keeps each address once, lowercased, in the order added', () => {
    expect(withAddresses(['ada@client.example'], ['Femi@Acme.example', 'ADA@client.example', 'femi@acme.example'])).toEqual(['ada@client.example', 'femi@acme.example']);
  });

  it('sorts an invitation’s answer by what happened to each address', () => {
    const outcome = outcomeOf([
      { email: 'ada@client.example', result: 'guest', status: 'invited', memberId: 'm-1', identityId: 'g-1', guestAddress: 'a' },
      { email: 'chidi@partner.example', result: 'guest', status: 'already_guest', memberId: 'm-2', identityId: 'g-2', guestAddress: 'c' },
      { email: 'femi@personal.example', result: 'external', identityId: 'g-3', accountType: 'personal' },
      { email: 'Ola@Client.example', result: 'refused', reason: 'limit_reached' },
    ]);
    expect(outcome.invited).toEqual(['ada@client.example']);
    expect(outcome.resent).toEqual(['chidi@partner.example']);
    expect(outcome.external).toEqual(['femi@personal.example']);
    expect([...outcome.refused]).toEqual([['ola@client.example', 'limit_reached']]);
  });

  it('words a whole refusal with what to do next', () => {
    expect(inviteFailureOf(new ApiError({ status: 402, code: 'GUEST_LIMIT_REACHED', message: 'x', details: { limit: 15 } }))).toBe(m.failed_.limit(15));
    expect(inviteFailureOf(new ApiError({ status: 402, code: 'GUEST_LIMIT_REACHED', message: 'x' }))).toBe(m.failed_.limit(null));
    expect(inviteFailureOf(new ApiError({ status: 403, code: 'MFA_REQUIRED', message: 'x' }))).toBe(m.failed_.secondStep);
    expect(inviteFailureOf(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' }))).toBe(m.failed_.offline);
    expect(inviteFailureOf(new ApiError({ status: 402, code: 'SUBSCRIPTION_REQUIRED', message: 'x' }))).toBe(m.failed_.subscription);
    expect(inviteFailureOf(new Error('boom'))).toBe(m.failed_.server);
  });
});
