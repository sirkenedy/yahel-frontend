import { ApiError } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { appsInUse, failureOf, isNameTaken } from './failures';
import { audiencesMessages } from './messages';

const m = audiencesMessages.errors;
const refused = (code: string, status = 400, details: Record<string, unknown> = {}) => new ApiError({ status, code, message: code, details });

describe('failureOf', () => {
  it.each([
    ['TARGET_AUDIENCE_PROTECTED', 403, m.protected],
    ['TARGET_AUDIENCE_AMBIGUOUS_EMAIL', 400, m.ambiguous],
    ['TARGET_AUDIENCE_MEMBERS_NOT_FOUND', 400, m.unknown('Northwind Studio')],
    ['TARGET_AUDIENCE_MEMBER_NOT_IN_TENANT', 400, m.notActive('Northwind Studio')],
    ['MFA_REQUIRED', 403, m.secondStep],
    ['RESOURCE_NOT_FOUND', 404, m.gone],
    ['SOMETHING_NEW', 500, m.server],
  ])('words %s plainly', (code, status, words) => {
    expect(failureOf(refused(code, status), 'Northwind Studio')).toBe(words);
  });

  it('names the guests the server refused', () => {
    expect(failureOf(refused('TARGET_AUDIENCE_GUEST_NOT_ALLOWED', 422, { emails: ['chidi@partner.example'] }), 'Northwind Studio')).toBe('Guests can’t be in a target audience. Leave out chidi@partner.example, then try again.');
  });

  it('lists the apps that still use an audience', () => {
    const error = refused('TARGET_AUDIENCE_IN_USE', 409, { apps: ['drive', 'chat', 'mail'] });
    expect(appsInUse(error)).toEqual(['drive', 'chat']);
    expect(failureOf(error, 'Northwind Studio')).toBe('It’s still used in Drive and Docs and Chat. Turn it off there, then try again.');
    expect(appsInUse(refused('VALIDATION_ERROR'))).toBeNull();
  });

  it('says when the connection is down, and spots a taken name', () => {
    expect(failureOf(new ApiError({ status: 0, code: 'NETWORK', message: 'offline' }), 'Northwind Studio')).toBe(m.offline);
    expect(isNameTaken(refused('DUPLICATE_RECORD', 409))).toBe(true);
  });
});
