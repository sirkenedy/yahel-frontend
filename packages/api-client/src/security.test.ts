import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from './client';
import { createSecurityClient } from './security';
import type { SecurityClient } from './security';
import spec from '../spec/openapi.json';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from './types';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const assertion: AuthenticationResponseJSON = { id: 'Y3JlZA', rawId: 'Y3JlZA', type: 'public-key', response: { clientDataJSON: 'cd', authenticatorData: 'ad', signature: 'sig' }, clientExtensionResults: {} };
const attestation: RegistrationResponseJSON = { id: 'bmV3', rawId: 'bmV3', type: 'public-key', response: { clientDataJSON: 'cd', attestationObject: 'ao' }, clientExtensionResults: {} };

const clientWith = (fetchMock: typeof fetch) => createSecurityClient(createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock }));

type Call = (api: SecurityClient) => Promise<unknown>;
const routes: [string, Call, string, string, unknown][] = [
  ['summary', (api) => api.summary(), 'GET', '/api/v1/me/security', undefined],
  ['checkup', (api) => api.checkup(), 'GET', '/api/v1/me/security/checkup', undefined],
  ['changePassword', (api) => api.changePassword('sunny mango river 42'), 'PUT', '/api/v1/me/password', { newPassword: 'sunny mango river 42' }],
  ['events.get', (api) => api.events.get('ev/1'), 'GET', '/api/v1/me/security/events/ev%2F1', undefined],
  ['events.recognise', (api) => api.events.recognise('ev-1'), 'POST', '/api/v1/me/security/events/ev-1/recognise', undefined],
  ['events.secure', (api) => api.events.secure('ev-1'), 'POST', '/api/v1/me/security/events/ev-1/secure', undefined],
  ['twoStep.on', (api) => api.twoStep.on(), 'POST', '/api/v1/me/two-step/on', undefined],
  ['twoStep.off', (api) => api.twoStep.off(), 'POST', '/api/v1/me/two-step/off', undefined],
  ['twoStep.promptPhones', (api) => api.twoStep.promptPhones(), 'GET', '/api/v1/me/two-step/prompt-phones', undefined],
  ['twoStep.phones.list', (api) => api.twoStep.phones.list(), 'GET', '/api/v1/me/two-step/phones', undefined],
  ['twoStep.phones.add', (api) => api.twoStep.phones.add('+447700900123'), 'POST', '/api/v1/me/two-step/phones', { phone: '+447700900123' }],
  ['twoStep.phones.remove', (api) => api.twoStep.phones.remove('ph-1'), 'DELETE', '/api/v1/me/two-step/phones/ph-1', undefined],
  ['twoStep.phones.makeFirst', (api) => api.twoStep.phones.makeFirst('ph-1'), 'PATCH', '/api/v1/me/two-step/phones/ph-1', { first: true }],
  ['authenticator.enrol', (api) => api.authenticator.enrol(), 'POST', '/api/v1/me/mfa/totp/enrol', undefined],
  ['authenticator.confirm', (api) => api.authenticator.confirm('123456'), 'POST', '/api/v1/me/mfa/totp/confirm', { code: '123456' }],
  ['authenticator.remove', (api) => api.authenticator.remove(), 'DELETE', '/api/v1/me/mfa/totp', undefined],
  ['backupCodes.get', (api) => api.backupCodes.get(), 'GET', '/api/v1/me/mfa/backup-codes', undefined],
  ['backupCodes.regenerate', (api) => api.backupCodes.regenerate(), 'POST', '/api/v1/me/mfa/backup-codes/regenerate', undefined],
  ['backupCodes.remove', (api) => api.backupCodes.remove(), 'DELETE', '/api/v1/me/mfa/backup-codes', undefined],
  ['passkeys.list', (api) => api.passkeys.list(), 'GET', '/api/v1/auth/passkey/list', undefined],
  ['passkeys.registerBegin', (api) => api.passkeys.registerBegin(), 'POST', '/api/v1/auth/passkey/register/begin', undefined],
  ['passkeys.registerFinish', (api) => api.passkeys.registerFinish({ challengeToken: 'pk-2', response: attestation }), 'POST', '/api/v1/auth/passkey/register/finish', { challengeToken: 'pk-2', response: attestation }],
  ['passkeys.rename', (api) => api.passkeys.rename('cred/1', 'Work laptop'), 'PATCH', '/api/v1/auth/passkey/cred%2F1', { name: 'Work laptop' }],
  ['passkeys.testBegin', (api) => api.passkeys.testBegin(), 'POST', '/api/v1/auth/passkey/test/begin', undefined],
  ['passkeys.testFinish', (api) => api.passkeys.testFinish({ challengeToken: 't-1', response: assertion }), 'POST', '/api/v1/auth/passkey/test/finish', { challengeToken: 't-1', response: assertion }],
  ['passkeys.remove', (api) => api.passkeys.remove('cred/1'), 'DELETE', '/api/v1/auth/passkey/cred%2F1', undefined],
  ['recovery.get', (api) => api.recovery.get(), 'GET', '/api/v1/me/recovery', undefined],
  ['recovery.setPhone', (api) => api.recovery.setPhone('+447700900123'), 'PUT', '/api/v1/me/recovery/phone', { phone: '+447700900123' }],
  ['recovery.removePhone', (api) => api.recovery.removePhone(), 'DELETE', '/api/v1/me/recovery/phone', undefined],
  ['recovery.sendEmailCode', (api) => api.recovery.sendEmailCode('amara@mail.example'), 'POST', '/api/v1/me/recovery/email/send-code', { email: 'amara@mail.example' }],
  ['recovery.verifyEmail', (api) => api.recovery.verifyEmail('482910'), 'POST', '/api/v1/me/recovery/email/verify', { code: '482910' }],
  ['devices.list', (api) => api.devices.list(), 'GET', '/api/v1/auth/devices', undefined],
  ['devices.groups', (api) => api.devices.groups(), 'GET', '/api/v1/auth/devices?groupBy=kind', undefined],
  ['devices.recognise', (api) => api.devices.recognise('client-1'), 'POST', '/api/v1/auth/devices/client-1/recognise', undefined],
  ['devices.signOut', (api) => api.devices.signOut('client-1'), 'DELETE', '/api/v1/auth/devices/client-1', undefined],
  ['devices.endSession', (api) => api.devices.endSession('s-1'), 'DELETE', '/api/v1/auth/sessions/s-1', undefined],
  ['devices.signOutOthers', (api) => api.devices.signOutOthers(), 'POST', '/api/v1/auth/sessions/revoke-others', undefined],
  ['reviewLinkedApp', (api) => api.reviewLinkedApp('kanban-cloud'), 'POST', '/api/v1/me/linked-apps/kanban-cloud/reviewed', undefined],
  ['confirm.start', (api) => api.confirm.start({ returnPath: '/u/0/security/password', secondStep: true }), 'POST', '/api/v1/me/confirm/challenges', { returnPath: '/u/0/security/password', secondStep: true }],
  ['confirm.get', (api) => api.confirm.get('ch-1'), 'GET', '/api/v1/me/confirm/challenges/ch-1', undefined],
  ['confirm.password', (api) => api.confirm.password('ch-1', 'secret'), 'POST', '/api/v1/me/confirm/challenges/ch-1/password', { password: 'secret' }],
  ['confirm.passkeyBegin', (api) => api.confirm.passkeyBegin('ch-1'), 'POST', '/api/v1/me/confirm/challenges/ch-1/passkey/begin', undefined],
  ['confirm.passkeyFinish', (api) => api.confirm.passkeyFinish('ch-1', { challengeToken: 'c-1', response: assertion }), 'POST', '/api/v1/me/confirm/challenges/ch-1/passkey/finish', { challengeToken: 'c-1', response: assertion }],
  ['confirm.totp', (api) => api.confirm.totp('ch-1', '123456'), 'POST', '/api/v1/me/confirm/challenges/ch-1/totp', { code: '123456' }],
  ['confirm.smsSend', (api) => api.confirm.smsSend('ch-1'), 'POST', '/api/v1/me/confirm/challenges/ch-1/sms/send', undefined],
  ['confirm.sms', (api) => api.confirm.sms('ch-1', '123456'), 'POST', '/api/v1/me/confirm/challenges/ch-1/sms', { code: '123456' }],
  ['confirm.backupCode', (api) => api.confirm.backupCode('ch-1', '4821 9073'), 'POST', '/api/v1/me/confirm/challenges/ch-1/backup-code', { code: '4821 9073' }],
];

describe('createSecurityClient', () => {
  it.each(routes)('%s calls its route as the signed-in person', async (_, call, method, path, body) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: { ok: true } }));

    await expect(call(clientWith(fetchMock as unknown as typeof fetch))).resolves.toEqual({ ok: true });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe(method);
    expect(init.body === undefined ? undefined : JSON.parse(init.body)).toEqual(body);
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it('calls only routes the backend describes', () => {
    const described = spec.paths as Record<string, Record<string, unknown>>;
    for (const [name, , method, path] of routes) {
      const template = Object.keys(described).find((candidate) => new RegExp(`^${candidate.replace(/\{\w+\}/g, '[^/]+')}$`).test(path.split('?')[0]!));
      expect(template && described[template]![method.toLowerCase()], name).toBeTruthy();
    }
  });

  it('lists security events with the filters and paging asked for, and keeps the paging', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: [{ id: 'ev-1' }], meta: { requestId: 'r', limit: 20, nextCursor: 'n', hasMore: true } }));

    const events = await clientWith(fetchMock as unknown as typeof fetch).events.list({ createdFrom: '2026-12-01T00:00:00.000Z', paginationMode: 'cursor', limit: 20 });

    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/api/v1/me/security/events?createdFrom=2026-12-01T00%3A00%3A00.000Z&paginationMode=cursor&limit=20');
    expect(events).toEqual({ items: [{ id: 'ev-1' }], meta: { limit: 20, nextCursor: 'n', hasMore: true } });
  });

  it('keeps what a CONFIRM_REQUIRED refusal asks for, so a second step can be asked for', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(403, { success: false, error: { code: 'CONFIRM_REQUIRED', message: 'Confirm it’s you' }, meta: { requestId: 'r', needs: 'secondStep' } }));

    await expect(clientWith(fetchMock as unknown as typeof fetch).twoStep.off()).rejects.toMatchObject({ status: 403, code: 'CONFIRM_REQUIRED', details: { needs: 'secondStep' } });
  });
});
