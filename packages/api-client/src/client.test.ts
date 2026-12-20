import { describe, expect, it, vi } from 'vitest';
import { createAdminClient } from './admin';
import type { AdminClient } from './admin';
import { MAX_RETRY_AFTER, createApiClient } from './client';
import type { ApiClientOptions } from './client';
import { ApiError, DOMAIN_NOT_VERIFIED, GUEST_LIMIT_REACHED, OU_NOT_EMPTY, isGuestLimitReached, SUBSCRIPTION_REQUIRED, isSubscriptionRequired, isUnitNotEmpty, isDirectoryInUse } from './errors';
import { isPhoneRequired } from './types';
import spec from '../spec/openapi.json';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from './types';

/** The admin methods over the base client, as the Admin app builds them. */
const adminClientOf = (options: ApiClientOptions) => createAdminClient(createApiClient(options));

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('createApiClient', () => {
  it('unwraps the success envelope and sends the bearer token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: { id: '1', email: 'a@b.c' }, meta: {} }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(api.me.get()).resolves.toEqual({ id: '1', email: 'a@b.c' });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://api.test/api/v1/me');
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it('sends the browser’s cookies and says it is the web client on every request, signed in or not', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: [] }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await api.auth.accounts();
    await api.me.get();

    for (const [, init] of fetchMock.mock.calls) {
      expect(init.credentials).toBe('include');
      expect(init.headers['X-Yahel-Client']).toBe('web');
    }
  });

  it.each([
    ['refresh', () => [{ slot: 2 }], 'POST', '/api/v1/auth/refresh', { slot: 2 }, { accessToken: 'a', expiresIn: 3600, slot: 2, handle: 'h-2' }],
    ['logout', () => [{ slot: 2 }], 'POST', '/api/v1/auth/logout', { slot: 2 }, { slot: 2 }],
    ['logoutBrowser', () => [], 'POST', '/api/v1/auth/logout-browser', undefined, null],
    ['accounts', () => [], 'GET', '/api/v1/auth/accounts', undefined, [{ handle: 'h-0', slot: 0, signedIn: true }]],
    ['removeAccount', () => ['h/1'], 'DELETE', '/api/v1/auth/accounts/h%2F1', undefined, { handle: 'h/1' }],
  ] as const)('auth.%s reaches the browser’s accounts by slot or handle, with cookies and no bearer token', async (method, args, verb, path, body, data) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect((api.auth[method] as (...input: unknown[]) => Promise<unknown>)(...args())).resolves.toEqual(data);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe(verb);
    expect(init.body === undefined ? undefined : JSON.parse(init.body)).toEqual(body);
    expect(init.headers.Authorization).toBeUndefined();
    expect(init.credentials).toBe('include');
  });

  it('throws an ApiError carrying the backend code and request id', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(400, { success: false, code: 'VALIDATION_ERROR', message: 'Request validation failed', meta: { requestId: 'r-1', validationErrors: ['email must be an email'] } }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', fetch: fetchMock });

    const error = await api.auth.login({ email: 'x', password: 'y' }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR', requestId: 'r-1', validationErrors: ['email must be an email'] });
  });

  it('carries the free addresses the server suggests when an address is taken', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(409, { success: false, error: { code: 'ADDRESS_UNAVAILABLE', message: 'That address is already in use' }, meta: { requestId: 'r-2', conflictingAddress: 'kofi@northwind.example', suggestions: ['kofi1@northwind.example', 'kofi.m@northwind.example'] } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', fetch: fetchMock, getAccessToken: () => 'token' });

    const error = await api.tenants.members.aliases.add('m-1', { username: 'kofi', domain: 'northwind.example' }).catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 409, code: 'ADDRESS_UNAVAILABLE', suggestions: ['kofi1@northwind.example', 'kofi.m@northwind.example'], details: { conflictingAddress: 'kofi@northwind.example', suggestions: ['kofi1@northwind.example', 'kofi.m@northwind.example'] } });
  });

  it('keeps what a refusal is about from its meta, without the request details', async () => {
    const rows = [{ index: 1, field: 'username', code: 'ADDRESS_UNAVAILABLE' }];
    const fetchMock = vi.fn().mockResolvedValue(json(400, { success: false, error: { code: 'VALIDATION_ERROR', message: 'Some people could not be created' }, meta: { rows, requestId: 'r-1', timestamp: '2026-12-02T10:00:00.000Z' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    const error = await api.tenants.members.create({ people: [] }).catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR', requestId: 'r-1', details: { rows } });
    expect((error as ApiError).details).not.toHaveProperty('requestId');
    expect(new ApiError({ status: 500, code: 'X', message: 'x' }).details).toEqual({});
  });

  it('refreshes once when the access token is refused and retries the request', async () => {
    let token = 'expired';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401, { success: false, code: 'SESSION_EXPIRED', message: 'Your session has expired' }))
      .mockResolvedValueOnce(json(200, { success: true, data: { id: '1' } }));
    const refreshSession = vi.fn().mockImplementation(async () => {
      token = 'fresh';
      return true;
    });
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => token, refreshSession, fetch: fetchMock });

    await expect(api.me.get()).resolves.toEqual({ id: '1' });
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[1]![1].headers.Authorization).toBe('Bearer fresh');
  });

  it('does not retry twice and surfaces the 401', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => json(401, { success: false, code: 'SESSION_EXPIRED', message: 'Your session has expired' }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 't', refreshSession: async () => true, fetch: fetchMock });

    await expect(api.me.get()).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports a network failure as status 0', async () => {
    const api = createApiClient({ baseUrl: 'http://api.test/api', fetch: vi.fn().mockRejectedValue(new TypeError('failed')) });

    await expect(api.auth.login({ email: 'a@b.c', password: 'p' })).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it.each([
    ['register', '/api/v1/auth/register', { email: 'amara.okafor@yahel.example', firstName: 'Amara', lastName: 'Okafor', dateOfBirth: '1994-03-14T00:00:00.000Z', password: 'Sunrise-over-Lekki-94' }, { message: 'Registration successful.' }],
    ['mfaChallenge', '/api/v1/auth/mfa/challenge', { challengeToken: 'c-1', code: '482910', trustDevice: false }, { accessToken: 'a', expiresIn: 3600, tokenType: 'Bearer', slot: 0, handle: 'h-0' }],
    ['forgotPassword', '/api/v1/auth/forgot-password', { email: 'amara@northwind.example' }, { message: 'If this email exists, a reset link has been sent' }],
    ['resetPassword', '/api/v1/auth/reset-password', { email: 'amara@northwind.example', token: 'A7kZq2', password: 'New-passw0rd-here' }, { message: 'Password reset successfully. Please log in again.' }],
    ['verifyEmail', '/api/v1/auth/verify-email', { email: 'amara@northwind.example', token: 'A7kZq2' }, { message: 'Email verified successfully' }],
    ['resendVerification', '/api/v1/auth/verify-email/resend', { email: 'amara@northwind.example' }, { message: 'If this email exists and is unverified, a new link has been sent' }],
    ['phoneChallengeSend', '/api/v1/auth/phone-challenge/send', { challengeToken: 'pc-1', phone: '+2348035550142' }, { message: 'Code sent.' }],
    ['phoneChallengeVerify', '/api/v1/auth/phone-challenge/verify', { challengeToken: 'pc-1', code: 'A7kZq2' }, { accessToken: 'a', expiresIn: 3600, tokenType: 'Bearer', slot: 0, handle: 'h-0' }],
  ] as const)('auth.%s posts its body to %s without a bearer token and unwraps the result', async (method, path, body, data) => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, { success: true, data }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect((api.auth[method] as (input: typeof body) => Promise<unknown>)(body)).resolves.toEqual(data);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(body);
    expect(init.headers.Authorization).toBeUndefined();
  });

  it.each([
    ['sendPhoneOtp', '/api/v1/auth/phone/send-otp', { phone: '+2348035550142' }, { message: 'Verification code sent.' }],
    ['verifyPhoneOtp', '/api/v1/auth/phone/verify', { phone: '+2348035550142', code: 'A7kZq2' }, { message: 'Phone number verified successfully.' }],
  ] as const)('auth.%s posts its body to %s as the signed-in person', async (method, path, body, data) => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, { success: true, data }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect((api.auth[method] as (input: typeof body) => Promise<unknown>)(body)).resolves.toEqual(data);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(JSON.parse(init.body)).toEqual(body);
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  const recovery = { recoveryEmail: { configured: false, value: null, lastUpdatedAt: null, pending: { value: 'a***@personal.example', requestedAt: '2026-11-22T10:00:00.000Z', usableAt: '2026-11-29T10:00:00.000Z' } }, phone: { configured: false, verified: false, value: null, lastUpdatedAt: null, pending: null } };

  it.each([
    ['updateEmail', 'PATCH', '/api/v1/me/recovery/email', { recoveryEmail: 'amara@personal.example' }],
    ['updatePhone', 'PATCH', '/api/v1/me/recovery/phone', { phone: '+2348035550142' }],
    ['verifyPhone', 'POST', '/api/v1/me/recovery/phone/verify', { code: 'A7kZq2' }],
  ] as const)('me.recovery.%s sends its body as the signed-in person and returns the masked methods', async (method, verb, path, body) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: recovery }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect((api.me.recovery[method] as (input: typeof body) => Promise<unknown>)(body)).resolves.toEqual(recovery);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe(verb);
    expect(JSON.parse(init.body)).toEqual(body);
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it('me.recovery.get asks for the masked methods as the signed-in person', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: recovery }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(api.me.recovery.get()).resolves.toEqual(recovery);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://api.test/api/v1/me/recovery');
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it.each([
    ['contexts', (api: ReturnType<typeof createApiClient>) => api.auth.contexts(), '/api/v1/auth/contexts', [{ type: 'tenant', tenantId: 't-1', displayName: 'Northwind Studio', logoUrl: null, role: 'OWNER', isCurrent: true }]],
    ['passkeys.list', (api: ReturnType<typeof createApiClient>) => api.auth.passkeys.list(), '/api/v1/auth/passkey/list', [{ credentialId: 'c-1', deviceName: null, aaguid: null, transports: ['internal'], lastUsedAt: null, createdAt: '2026-11-24T10:00:00.000Z' }]],
  ] as const)('auth.%s reads %s as the signed-in person', async (_, call, path, data) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(call(api)).resolves.toEqual(data);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it.each([
    ['get', (api: AdminClient) => api.tenants.get(), 'GET', '/api/v1/admin/tenants/me', { _id: 't-1', slug: 'northwind', displayName: 'Northwind Studio', status: 'pending_setup', primaryDomainId: null, settings: { passwords: { temporary: { ttlDays: 7 } } }, billing: { id: 'b-1', plan: 'business', status: 'trialing', trial: { daysLeft: 12, ended: false }, seats: { used: 6, limit: 10 } } }],
    ['dashboard', (api: AdminClient) => api.tenants.dashboard(), 'GET', '/api/v1/admin/dashboard', { people: { total: 6, active: 4, invited: 1, suspended: 1, guests: 0, faces: [] }, twoStep: { enrolled: 2, total: 4, required: 0, requiredNotEnrolled: 0 }, primaryDomain: null, setup: { items: [{ id: 'account', done: true, available: true }], done: 1, available: 3 }, billing: { status: 'trialing' } }],
    ['domains.list', (api: AdminClient) => api.tenants.domains.list(), 'GET', '/api/v1/admin/domains', [{ _id: 'd-1', domain: 'northwind.example', method: 'TXT', status: 'pending', isPrimary: false }]],
    ['domains.verify', (api: AdminClient) => api.tenants.domains.verify('d-1'), 'POST', '/api/v1/admin/domains/d-1/verify', { domain: { _id: 'd-1' }, verified: true, becamePrimary: true, tenantActivated: true }],
    ['domains.setPrimary', (api: AdminClient) => api.tenants.domains.setPrimary('d-1'), 'PATCH', '/api/v1/admin/domains/d-1/set-primary', { _id: 'd-1', isPrimary: true }],
    ['domains.remove', (api: AdminClient) => api.tenants.domains.remove('d-1'), 'DELETE', '/api/v1/admin/domains/d-1', null],
    ['members.changeUnit', (api: AdminClient) => api.tenants.members.changeUnit('m-1', 'ou-2'), 'PATCH', '/api/v1/admin/members/m-1/ou', { _id: 'm-1', ouPath: '/lagos' }],
    ['units.list', (api: AdminClient) => api.tenants.units.list(), 'GET', '/api/v1/admin/organizational-units', [{ _id: 'ou-1', name: 'Northwind', path: '/', parentId: null }]],
    ['units.get', (api: AdminClient) => api.tenants.units.get('ou-2'), 'GET', '/api/v1/admin/organizational-units/ou-2', { _id: 'ou-2', name: 'Lagos office', path: '/lagos', parentId: 'ou-1', description: null, createdBy: 'g-1' }],
    ['units.remove', (api: AdminClient) => api.tenants.units.remove('ou-2'), 'DELETE', '/api/v1/admin/organizational-units/ou-2', null],
    ['groups.get', (api: AdminClient) => api.tenants.groups.get('g-1'), 'GET', '/api/v1/admin/groups/g-1', { _id: 'g-1', name: 'Engineering', email: 'engineering@northwind.example', accessType: 'team' }],
    ['groups.remove', (api: AdminClient) => api.tenants.groups.remove('g-1'), 'DELETE', '/api/v1/admin/groups/g-1', null],
    ['audiences.get', (api: AdminClient) => api.tenants.audiences.get('ta-1'), 'GET', '/api/v1/admin/target-audiences/ta-1', { _id: 'ta-1', name: 'Team leads', isDefault: false }],
    ['audiences.remove', (api: AdminClient) => api.tenants.audiences.remove('ta-1'), 'DELETE', '/api/v1/admin/target-audiences/ta-1', null],
    ['members.get', (api: AdminClient) => api.tenants.members.get('m-1'), 'GET', '/api/v1/admin/members/m-1', { _id: 'm-1' }],
    ['members.update', (api: AdminClient) => api.tenants.members.update('m-1', { role: 'ADMIN' }), 'PATCH', '/api/v1/admin/members/m-1', { _id: 'm-1', role: 'ADMIN' }],
    ['members.suspend', (api: AdminClient) => api.tenants.members.suspend('m-1'), 'POST', '/api/v1/admin/members/m-1/suspend', { _id: 'm-1', status: 'suspended' }],
    ['members.reactivate', (api: AdminClient) => api.tenants.members.reactivate('m-1'), 'POST', '/api/v1/admin/members/m-1/reactivate', { _id: 'm-1', status: 'active' }],
    ['members.remove', (api: AdminClient) => api.tenants.members.remove('m-1'), 'DELETE', '/api/v1/admin/members/m-1', null],
    ['members.resendInvite', (api: AdminClient) => api.tenants.members.resendInvite('m-1'), 'POST', '/api/v1/admin/members/m-1/resend-invite', null],
    ['members.signOut', (api: AdminClient) => api.tenants.members.signOut('m-1'), 'POST', '/api/v1/admin/members/m-1/sign-out', { revokedSessions: 3 }],
    ['members.restore', (api: AdminClient) => api.tenants.members.restore('m-1'), 'POST', '/api/v1/admin/members/m-1/restore', { _id: 'm-1', status: 'active' }],
    ['members.aliases.remove', (api: AdminClient) => api.tenants.members.aliases.remove('m-1', 'a-1'), 'DELETE', '/api/v1/admin/members/m-1/aliases/a-1', null],
    ['members.cancelInvite', (api: AdminClient) => api.tenants.members.cancelInvite('m-1'), 'DELETE', '/api/v1/admin/members/m-1/invite', null],
    ['members.security', (api: AdminClient) => api.tenants.members.security('m-1'), 'GET', '/api/v1/admin/members/m-1/security', { password: { lastChangedAt: null, mustChangeAtNextSignIn: false }, twoStep: { enrolled: true, methods: ['totp'], required: false, backupCodesRemaining: 6 }, recovery: { email: 'kofi@example.com', phone: null, phoneVerified: false }, counts: { passkeys: 0, devices: 2 } }],
    ['members.removePasskey', (api: AdminClient) => api.tenants.members.removePasskey('m-1', 'pk-1'), 'DELETE', '/api/v1/admin/members/m-1/passkeys/pk-1', null],
    ['members.backupCodes', (api: AdminClient) => api.tenants.members.backupCodes('m-1'), 'POST', '/api/v1/admin/members/m-1/backup-codes', { codes: ['3f9a1c0b7e', 'a02d5e8c41'] }],
  ] as const)('tenants.%s sends %s to the signed-in workspace, named only by the token', async (_, call, method, path, data) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(call(api)).resolves.toEqual(data);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe(method);
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it.each([
    ['members.update', (api: AdminClient) => api.tenants.members.update('m-1', { profile: { employee: { jobTitle: 'Operations lead', department: null } } }), 'PATCH', '/api/v1/admin/members/m-1', { profile: { employee: { jobTitle: 'Operations lead', department: null } } }, { _id: 'm-1' }],
    ['members.create', (api: AdminClient) => api.tenants.members.create({ ouId: 'ou-2', people: [{ firstName: 'Kofi', lastName: 'Asante', username: 'kofi.asante', domain: 'northwind.example', sendTo: 'kofi@example.com' }] }), 'POST', '/api/v1/admin/members', { ouId: 'ou-2', people: [{ firstName: 'Kofi', lastName: 'Asante', username: 'kofi.asante', domain: 'northwind.example', sendTo: 'kofi@example.com' }] }, { items: [{ memberId: 'm-9', email: 'kofi.asante@northwind.example', temporaryPassword: 'Xk7#pQ2mLw9a', sentTo: 'kofi@example.com', ou: { _id: 'ou-2', name: 'Lagos office' } }] }],
    ['members.sendSignInInstructions', (api: AdminClient) => api.tenants.members.sendSignInInstructions('m-9', 'kofi@example.com'), 'POST', '/api/v1/admin/members/m-9/sign-in-instructions', { sendTo: 'kofi@example.com' }, { sentTo: 'kofi@example.com', temporaryPassword: 'Pq9#zR4nTb2c' }],
    ['members.addressAvailability', (api: AdminClient) => api.tenants.members.addressAvailability({ addresses: [{ username: 'kofi', domain: 'northwind.example' }] }), 'POST', '/api/v1/admin/members/address-availability', { addresses: [{ username: 'kofi', domain: 'northwind.example' }] }, { items: [{ address: 'kofi@northwind.example', available: false, suggestions: ['kofi.a@northwind.example'] }] }],
    ['members.bulkMove', (api: AdminClient) => api.tenants.members.bulkMove(['m-1', 'm-2'], 'ou-2'), 'POST', '/api/v1/admin/members/bulk-move', { memberIds: ['m-1', 'm-2'], ouId: 'ou-2' }, { succeeded: ['m-1'], failed: [{ memberId: 'm-2', code: 'FORBIDDEN' }] }],
    ['members.bulkSuspend', (api: AdminClient) => api.tenants.members.bulkSuspend(['m-1']), 'POST', '/api/v1/admin/members/bulk-suspend', { memberIds: ['m-1'] }, { succeeded: ['m-1'], failed: [] }],
    ['members.bulkReactivate', (api: AdminClient) => api.tenants.members.bulkReactivate(['m-1']), 'POST', '/api/v1/admin/members/bulk-reactivate', { memberIds: ['m-1'] }, { succeeded: [], failed: [{ memberId: 'm-1', code: 'SEAT_LIMIT_REACHED' }] }],
    ['members.bulkRestore', (api: AdminClient) => api.tenants.members.bulkRestore(['m-1', 'm-2']), 'POST', '/api/v1/admin/members/bulk-restore', { memberIds: ['m-1', 'm-2'] }, { succeeded: ['m-1'], failed: [{ memberId: 'm-2', code: 'MEMBER_RESTORE_EXPIRED' }] }],
    ['members.bulkRemove', (api: AdminClient) => api.tenants.members.bulkRemove(['m-1']), 'POST', '/api/v1/admin/members/bulk-remove', { memberIds: ['m-1'] }, { succeeded: ['m-1'], failed: [] }],
    ['members.resetPassword', (api: AdminClient) => api.tenants.members.resetPassword('m-1', { mode: 'generate', requireChangeAtNextSignIn: true, signOutEverywhere: true }), 'POST', '/api/v1/admin/members/m-1/password-reset', { mode: 'generate', requireChangeAtNextSignIn: true, signOutEverywhere: true }, { resetId: 'r-1', password: 'Kx7#mPq2', requireChangeAtNextSignIn: true, revokedSessions: 2 }],
    ['members.emailPassword', (api: AdminClient) => api.tenants.members.emailPassword('m-1', 'r-1', { sendTo: 'personal_email' }), 'POST', '/api/v1/admin/members/m-1/password-reset/r-1/email', { sendTo: 'personal_email' }, null],
    ['members.updateRecovery', (api: AdminClient) => api.tenants.members.updateRecovery('m-1', { email: 'kofi.home@example.com', phone: null }), 'PATCH', '/api/v1/admin/members/m-1/recovery', { email: 'kofi.home@example.com', phone: null }, { email: 'kofi.home@example.com', phone: null, phoneVerified: false }],
    ['members.updateSecurity', (api: AdminClient) => api.tenants.members.updateSecurity('m-1', { requirePasswordChange: true }), 'PATCH', '/api/v1/admin/members/m-1/security', { requirePasswordChange: true }, { requirePasswordChange: true }],
    ['members.changePrimaryAddress', (api: AdminClient) => api.tenants.members.changePrimaryAddress('m-1', { username: 'amaka.bello', domain: 'northwind.example' }), 'PUT', '/api/v1/admin/members/m-1/primary-address', { username: 'amaka.bello', domain: 'northwind.example' }, { email: 'amaka.bello@northwind.example', previousEmailKeptAsAlias: 'amaka.obi@northwind.example', signInDetailsResent: false }],
    ['members.aliases.add', (api: AdminClient) => api.tenants.members.aliases.add('m-1', { username: 'billing', domain: 'northwind.example' }), 'POST', '/api/v1/admin/members/m-1/aliases', { username: 'billing', domain: 'northwind.example' }, { _id: 'a-1', address: 'billing@northwind.example', domain: 'northwind.example', createdAt: '2026-12-01T10:00:00.000Z' }],
    ['members.setGroups', (api: AdminClient) => api.tenants.members.setGroups('m-1', [{ groupId: 'g-1', role: 'member' }, { groupId: 'g-2', role: 'owner' }]), 'PUT', '/api/v1/admin/members/m-1/groups', { groups: [{ groupId: 'g-1', role: 'member' }, { groupId: 'g-2', role: 'owner' }] }, { items: [{ group: { _id: 'g-1', name: 'Everyone', email: 'everyone@northwind.example' }, how: 'direct', role: 'member' }] }],
    ['units.create', (api: AdminClient) => api.tenants.units.create({ name: 'Lagos office', parentId: 'ou-1', description: 'Everyone in Lagos' }), 'POST', '/api/v1/admin/organizational-units', { name: 'Lagos office', parentId: 'ou-1', description: 'Everyone in Lagos' }, { _id: 'ou-2', name: 'Lagos office', path: '/lagos', parentId: 'ou-1', description: null, createdBy: 'g-1' }],
    ['units.update', (api: AdminClient) => api.tenants.units.update('ou-2', { name: 'Lagos studio', policies: { mfaRequired: true } }), 'PATCH', '/api/v1/admin/organizational-units/ou-2', { name: 'Lagos studio', policies: { mfaRequired: true } }, { _id: 'ou-2', name: 'Lagos studio', policies: { mfaRequired: true } }],
    ['units.move', (api: AdminClient) => api.tenants.units.move('ou-2', 'ou-3'), 'PATCH', '/api/v1/admin/organizational-units/ou-2/move', { parentId: 'ou-3' }, { _id: 'ou-2', parentId: 'ou-3', path: '/accra/lagos' }],
    ['groups.create', (api: AdminClient) => api.tenants.groups.create({ name: 'Engineering', emailLocalPart: 'engineering', emailDomain: 'northwind.example', labels: ['mailing'] }), 'POST', '/api/v1/admin/groups', { name: 'Engineering', emailLocalPart: 'engineering', emailDomain: 'northwind.example', labels: ['mailing'] }, { _id: 'g-1', name: 'Engineering', email: 'engineering@northwind.example', accessType: 'team' }],
    ['groups.update', (api: AdminClient) => api.tenants.groups.update('g-1', { description: 'Builds the product', labels: ['mailing', 'security'] }), 'PATCH', '/api/v1/admin/groups/g-1', { description: 'Builds the product', labels: ['mailing', 'security'] }, { _id: 'g-1', name: 'Engineering', email: 'engineering@northwind.example', accessType: 'team' }],
    ['groups.updateAccessSettings', (api: AdminClient) => api.tenants.groups.updateAccessSettings('g-1', { accessSettings: { contactOwners: { owners: true, managers: true, members: true, entireOrg: true, external: false }, viewConversations: { owners: true, managers: true, members: true, entireOrg: false, external: false }, post: { owners: true, managers: true, members: true, entireOrg: false, external: false }, viewMembers: { owners: true, managers: true, members: true, entireOrg: false, external: false }, manageMembers: { owners: true, managers: true, members: false, entireOrg: false, external: false } }, joinPolicy: 'invited_only', allowExternalMembers: false }), 'PATCH', '/api/v1/admin/groups/g-1/access-settings', { accessSettings: { contactOwners: { owners: true, managers: true, members: true, entireOrg: true, external: false }, viewConversations: { owners: true, managers: true, members: true, entireOrg: false, external: false }, post: { owners: true, managers: true, members: true, entireOrg: false, external: false }, viewMembers: { owners: true, managers: true, members: true, entireOrg: false, external: false }, manageMembers: { owners: true, managers: true, members: false, entireOrg: false, external: false } }, joinPolicy: 'invited_only', allowExternalMembers: false }, { _id: 'g-1', accessType: 'team' }],
    ['audiences.create', (api: AdminClient) => api.tenants.audiences.create({ name: 'Team leads', description: 'Everyone who leads a team' }), 'POST', '/api/v1/admin/target-audiences', { name: 'Team leads', description: 'Everyone who leads a team' }, { _id: 'ta-1', name: 'Team leads', isDefault: false }],
    ['audiences.update', (api: AdminClient) => api.tenants.audiences.update('ta-1', { name: 'Leads' }), 'PATCH', '/api/v1/admin/target-audiences/ta-1', { name: 'Leads' }, { _id: 'ta-1', name: 'Leads' }],
    ['audiences.members.add', (api: AdminClient) => api.tenants.audiences.members.add('ta-1', ['kofi@northwind.example', 'engineering@northwind.example']), 'POST', '/api/v1/admin/target-audiences/ta-1/members', { members: [{ email: 'kofi@northwind.example' }, { email: 'engineering@northwind.example' }] }, { added: [{ email: 'engineering@northwind.example', subject: 'group:g-1#member' }], alreadyMember: ['kofi@northwind.example'] }],
    ['audiences.members.remove', (api: AdminClient) => api.tenants.audiences.members.remove('ta-1', ['kofi@northwind.example']), 'POST', '/api/v1/admin/target-audiences/ta-1/members/bulk-remove', { members: [{ email: 'kofi@northwind.example' }] }, { removed: [{ email: 'kofi@northwind.example', subject: 'user:g-2' }], notMember: [] }],
  ] as const)('tenants.%s sends its body to the signed-in workspace and answers with what the server says', async (_, call, method, path, body, data) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(call(api)).resolves.toEqual(data);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe(method);
    expect(JSON.parse(init.body)).toEqual(body);
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it('members.list asks the server to filter, sort and page, and keeps the paging the envelope carries', async () => {
    const items = [{ _id: 'm-1', person: { displayName: 'Kofi Asante' } }];
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: items, meta: { page: 2, limit: 25, total: 31, totalPages: 2, nextPage: null, previousPage: 1, requestId: 'r-1', timestamp: '2026-12-02T10:00:00.000Z' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    const page = await api.tenants.members.list({ search: 'kofi', ouIds: ['ou-1', 'ou-2'], includeSubUnits: false, status: 'active', role: 'MEMBER', type: 'internal', isTwoStepEnrolled: true, sort: 'lastSignInAt', order: 'ASC', page: 2, limit: 25 });

    expect(page).toEqual({ items, meta: { page: 2, limit: 25, total: 31, totalPages: 2, nextPage: null, previousPage: 1 } });
    expect(page.meta.total).toBe(31);
    const [url, init] = fetchMock.mock.calls[0]!;
    const sent = new URL(url);
    expect(sent.pathname).toBe('/api/v1/admin/members');
    expect(Object.fromEntries(sent.searchParams)).toEqual({ search: 'kofi', ouIds: 'ou-1,ou-2', includeSubUnits: 'false', status: 'active', role: 'MEMBER', type: 'internal', isTwoStepEnrolled: 'true', sort: 'lastSignInAt', order: 'ASC', page: '2', limit: '25' });
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it('members.guests.list asks the members list for guests with the list filters, in either paging mode, and keeps the paging', async () => {
    const items = [{ _id: 'm-9', type: 'guest', guestAddress: 'ada_client.example@northwind.example.guest.yahel.example', realEmail: 'ada@client.example', invitedBy: null, inviteSource: 'platform' }];
    const meta = { page: 1, limit: 50, total: 1, totalPages: 1, nextPage: null, previousPage: null };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(200, { success: true, data: items, meta: { ...meta, requestId: 'r-1' } }))
      .mockResolvedValueOnce(json(200, { success: true, data: [], meta: { limit: 50, nextCursor: null, hasMore: false, requestId: 'r-2' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(
      api.tenants.members.guests.list({ search: 'ada', status: 'invited', createdFrom: '2026-12-01', createdTo: '2026-12-13', lastSignInFrom: '2026-11-01', lastSignInTo: '2026-12-13', sort: 'lastSignInAt', order: 'DESC', page: 1, limit: 50 }),
    ).resolves.toEqual({ items, meta });
    await expect(api.tenants.members.guests.list({ paginationMode: 'cursor', limit: 50 })).resolves.toEqual({ items: [], meta: { limit: 50, nextCursor: null, hasMore: false } });

    const [url, init] = fetchMock.mock.calls[0]!;
    const sent = new URL(url);
    expect(sent.pathname).toBe('/api/v1/admin/members');
    expect(Object.fromEntries(sent.searchParams)).toEqual({ search: 'ada', status: 'invited', createdFrom: '2026-12-01', createdTo: '2026-12-13', lastSignInFrom: '2026-11-01', lastSignInTo: '2026-12-13', sort: 'lastSignInAt', order: 'DESC', page: '1', limit: '50', type: 'guest' });
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer token-1');
    expect(fetchMock.mock.calls[1]![0]).toBe('http://api.test/api/v1/admin/members?paginationMode=cursor&limit=50&type=guest');
  });

  it('members.guests.invite sends the guests and answers with each email’s result; a whole refusal is an ApiError with its limit', async () => {
    const items = [
      { email: 'ada@client.example', result: 'guest', status: 'invited', memberId: 'm-9', identityId: 'g-9', guestAddress: 'ada_client.example@northwind.example.guest.yahel.example' },
      { email: 'femi@yahel.example', result: 'external' },
      { email: 'tunde@northwind.example', result: 'refused', reason: 'own_domain' },
    ];
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(201, { success: true, data: { items } }))
      .mockResolvedValueOnce(json(402, { success: false, error: { code: 'GUEST_LIMIT_REACHED', message: 'x' }, meta: { limit: 50, used: 49, requested: 3, requestId: 'r-3' } }))
      .mockResolvedValueOnce(json(422, { success: false, error: { code: 'DOMAIN_NOT_VERIFIED', message: 'x' }, meta: { requestId: 'r-4' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });
    const guests = [{ email: 'ada@client.example' }, { email: 'femi@yahel.example', firstName: 'Femi', lastName: 'Ade' }, { email: 'tunde@northwind.example' }];

    await expect(api.tenants.members.guests.invite(guests, 'Welcome to the Lagos project.')).resolves.toEqual({ items });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://api.test/api/v1/admin/members/guests/invite');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ guests, note: 'Welcome to the Lagos project.' });
    expect(init.headers.Authorization).toBe('Bearer token-1');

    const limited = await api.tenants.members.guests.invite(guests).catch((error: unknown) => error);
    expect(isGuestLimitReached(limited)).toBe(true);
    expect(limited).toMatchObject({ status: 402, code: GUEST_LIMIT_REACHED, details: { limit: 50, used: 49, requested: 3 } });
    await expect(api.tenants.members.guests.invite(guests)).rejects.toMatchObject({ status: 422, code: DOMAIN_NOT_VERIFIED });
    // Without a note, the body carries none.
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toEqual({ guests });
  });

  it('members.guests.export downloads the members export kept to guests, with the list filters', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('First name,Last name\r\n', { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="members-2026-12-13.csv"' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    const file = await api.tenants.members.guests.export({ search: 'ada', status: 'active', lastSignInFrom: '2026-12-01', lastSignInTo: '2026-12-13' });

    expect(file.filename).toBe('members-2026-12-13.csv');
    expect(await file.blob.text()).toContain('First name,Last name');
    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/api/v1/admin/members/export?search=ada&status=active&lastSignInFrom=2026-12-01&lastSignInTo=2026-12-13&type=guest');
    expect(fetchMock.mock.calls[0]![1].headers.Authorization).toBe('Bearer token-1');
  });

  it('members.list in cursor mode passes the cursor on and answers with the next one', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: [], meta: { limit: 50, nextCursor: 'c-2', hasMore: true, requestId: 'r-1' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    const page = await api.tenants.members.list({ paginationMode: 'cursor', cursor: 'c-1', ouIds: [], search: '' });

    expect(page).toEqual({ items: [], meta: { limit: 50, nextCursor: 'c-2', hasMore: true } });
    expect(page.meta.nextCursor).toBe('c-2');
    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/api/v1/admin/members?paginationMode=cursor&cursor=c-1');
  });

  it('members.list sends no query when asked for nothing, and listRemoved asks for removed people only', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => json(200, { success: true, data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1, nextPage: null, previousPage: null } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await api.tenants.members.list();
    await expect(api.tenants.members.listRemoved()).resolves.toEqual({ items: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1, nextPage: null, previousPage: null } });

    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/api/v1/admin/members');
    expect(fetchMock.mock.calls[1]![0]).toBe('http://api.test/api/v1/admin/members?limit=100&status=removed');
  });

  it.each([
    ['passkeys', (api: AdminClient) => api.tenants.members.passkeys('m-1', { limit: 20, page: 2 }), [{ _id: 'pk-1', deviceName: 'YubiKey 5', createdAt: '2026-11-03T10:00:00.000Z', lastUsedAt: null }]],
    ['devices', (api: AdminClient) => api.tenants.members.devices('m-1', { limit: 20, page: 2 }), [{ _id: 'dv-1', name: 'Chrome on Mac', os: 'macOS', lastSeenAt: '2026-12-01T10:00:00.000Z', location: { city: 'Lagos', country: 'NG' }, signedIn: true }]],
  ] as const)('members.%s reads one person’s list, a page at a time, with its paging', async (name, call, items) => {
    const meta = { page: 2, limit: 20, total: 21, totalPages: 2, nextPage: null, previousPage: 1 };
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: items, meta: { ...meta, requestId: 'r-1' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(call(api)).resolves.toEqual({ items, meta });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test/api/v1/admin/members/m-1/${name}?limit=20&page=2`);
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it('groups.list sends the search, labels as one list, the access type and the paging, and keeps the paging the envelope carries', async () => {
    const items = [{ _id: 'g-1', name: 'Engineering' }];
    const meta = { page: 2, limit: 25, total: 26, totalPages: 2, nextPage: null, previousPage: 1 };
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: items, meta: { ...meta, requestId: 'r-1' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(api.tenants.groups.list({ search: 'eng', labels: ['mailing', 'security'], accessType: 'team', order: 'ASC', page: 2, limit: 25 })).resolves.toEqual({ items, meta });

    const [url, init] = fetchMock.mock.calls[0]!;
    const sent = new URL(url);
    expect(sent.pathname).toBe('/api/v1/admin/groups');
    expect(Object.fromEntries(sent.searchParams)).toEqual({ search: 'eng', labels: 'mailing,security', accessType: 'team', order: 'ASC', page: '2', limit: '25' });
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it.each([
    ['groups.list', (api: AdminClient) => api.tenants.groups.list({ paginationMode: 'cursor', cursor: 'c-1', labels: [] }), '/api/v1/admin/groups?paginationMode=cursor&cursor=c-1'],
    ['audiences.list', (api: AdminClient) => api.tenants.audiences.list({ paginationMode: 'cursor', cursor: 'c-1', search: '' }), '/api/v1/admin/target-audiences?paginationMode=cursor&cursor=c-1'],
    ['audiences.members.list', (api: AdminClient) => api.tenants.audiences.members.list('ta-1', { paginationMode: 'cursor', cursor: 'c-1' }), '/api/v1/admin/target-audiences/ta-1/members?paginationMode=cursor&cursor=c-1'],
  ] as const)('%s in cursor mode passes the cursor on and answers with the next one', async (_, call, path) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: [], meta: { limit: 50, nextCursor: 'c-2', hasMore: true, requestId: 'r-1' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    const page = await call(api);

    expect(page).toEqual({ items: [], meta: { limit: 50, nextCursor: 'c-2', hasMore: true } });
    expect(page.meta.nextCursor).toBe('c-2');
    expect(fetchMock.mock.calls[0]![0]).toBe(`http://api.test${path}`);
  });

  it.each([
    ['audiences.list', (api: AdminClient) => api.tenants.audiences.list({ search: 'lead', isDefault: false, page: 2, limit: 20 }), '/api/v1/admin/target-audiences?search=lead&isDefault=false&page=2&limit=20', [{ _id: 'ta-1', name: 'Team leads', isDefault: false }]],
    ['audiences.members.list', (api: AdminClient) => api.tenants.audiences.members.list('ta-1', { search: 'kofi', page: 2, limit: 20 }), '/api/v1/admin/target-audiences/ta-1/members?search=kofi&page=2&limit=20', [{ _id: 'g-2', kind: 'user', name: 'Kofi Asante', email: 'kofi@northwind.example', photoUrl: null }]],
  ] as const)('%s reads a page at a time, with its paging', async (_, call, path, items) => {
    const meta = { page: 2, limit: 20, total: 21, totalPages: 2, nextPage: null, previousPage: 1 };
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: items, meta: { ...meta, requestId: 'r-1' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(call(api)).resolves.toEqual({ items, meta });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it('groups.list and audiences.list send no query when asked for nothing', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => json(200, { success: true, data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1, nextPage: null, previousPage: null } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await api.tenants.groups.list();
    await api.tenants.audiences.list();

    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/api/v1/admin/groups');
    expect(fetchMock.mock.calls[1]![0]).toBe('http://api.test/api/v1/admin/target-audiences');
  });

  it.each([
    ['groups.emailAvailability', (api: AdminClient, signal: AbortSignal) => api.tenants.groups.emailAvailability({ local: 'design team', domain: 'northwind.example' }, signal), '/api/v1/admin/groups/email-availability?local=design+team&domain=northwind.example', { available: false, reason: 'already_taken' }],
    ['audiences.nameAvailability', (api: AdminClient, signal: AbortSignal) => api.tenants.audiences.nameAvailability('Leads & managers', signal), '/api/v1/admin/target-audiences/name-availability?name=Leads+%26+managers', { available: true }],
  ] as const)('%s asks with the query string and passes the signal on, so a newer check can replace it', async (_, call, path, data) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });
    const signal = new AbortController().signal;

    await expect(call(api, signal)).resolves.toEqual(data);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe('GET');
    expect(init.signal).toBe(signal);
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it('auth.completePasswordChange posts the token and the new password without a bearer token, and answers with the session', async () => {
    const tokens = { accessToken: 'a', expiresIn: 3600, tokenType: 'Bearer', slot: 0, handle: 'h-0' };
    const fetchMock = vi.fn().mockResolvedValue(json(201, { success: true, data: tokens }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(api.auth.completePasswordChange({ passwordChangeToken: 'pct-1', newPassword: 'Brand-new-1!' })).resolves.toEqual(tokens);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://api.test/api/v1/auth/password-change-required');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBeUndefined();
    expect(JSON.parse(init.body)).toEqual({ passwordChangeToken: 'pct-1', newPassword: 'Brand-new-1!' });
  });

  it.each([
    ['request', (api: ReturnType<typeof createApiClient>) => api.oauth.request('a3f9'.repeat(16)), 'GET', `/api/v1/oauth2/requests/${'a3f9'.repeat(16)}`, undefined, { app: { name: 'Yahel Mail' } }],
    ['decision', (api: ReturnType<typeof createApiClient>) => api.oauth.decision('a3f9'.repeat(16)), 'GET', `/api/v1/oauth2/requests/${'a3f9'.repeat(16)}/decision`, 'Bearer token-1', { blocked: false, alreadyGranted: [], toGrant: ['openid'], needsConsent: true, unverifiedWarning: false }],
    ['approve', (api: ReturnType<typeof createApiClient>) => api.oauth.approve('a3f9'.repeat(16)), 'POST', `/api/v1/oauth2/requests/${'a3f9'.repeat(16)}/approve`, 'Bearer token-1', { redirectTo: 'https://mail.yahel.example/cb?code=c&state=s' }],
    ['deny', (api: ReturnType<typeof createApiClient>) => api.oauth.deny('a3f9'.repeat(16)), 'POST', `/api/v1/oauth2/requests/${'a3f9'.repeat(16)}/deny`, undefined, { redirectTo: 'https://mail.yahel.example/cb?error=access_denied' }],
  ] as const)('oauth.%s sends %s to the request, with the bearer token only once signed in', async (_, call, method, path, authorization, data) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(call(api)).resolves.toEqual(data);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe(method);
    expect(init.headers.Authorization).toBe(authorization);
  });

  it('oauth.approve sends the ticked scopes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: { redirectTo: 'https://app.example/cb?code=c' } }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await api.oauth.approve('a3f9'.repeat(16), { scopes: ['calendar.read'] });

    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ scopes: ['calendar.read'] });
  });

  it('linkedApps lists, reads and removes an app as the signed-in account', async () => {
    const app = { clientId: 'kanban-cloud', name: 'Kanban Cloud', verified: true, signIn: { scopes: ['openid'], since: '2026-12-03T09:00:00.000Z' }, dataAccess: [], lastUsedAt: null };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(200, { success: true, data: [app] }))
      .mockResolvedValueOnce(json(200, { success: true, data: { ...app, about: { website: 'https://kanbancloud.example' } } }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(api.linkedApps.list()).resolves.toEqual([app]);
    await expect(api.linkedApps.get('kanban cloud')).resolves.toMatchObject({ about: { website: 'https://kanbancloud.example' } });
    await expect(api.linkedApps.remove('kanban-cloud', 'signIn')).resolves.toBeNull();

    const calls = fetchMock.mock.calls.map(([url, init]) => [url, init.method, init.headers.Authorization]);
    expect(calls).toEqual([
      ['http://api.test/api/v1/me/linked-apps', 'GET', 'Bearer token-1'],
      ['http://api.test/api/v1/me/linked-apps/kanban%20cloud', 'GET', 'Bearer token-1'],
      ['http://api.test/api/v1/me/linked-apps/kanban-cloud?part=signIn', 'DELETE', 'Bearer token-1'],
    ]);
  });

  it('keeps the one-time token a sign-in refused with FIRST_LOGIN_PASSWORD_CHANGE_REQUIRED carries', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(403, { success: false, error: { code: 'FIRST_LOGIN_PASSWORD_CHANGE_REQUIRED', message: 'Choose a new password' }, meta: { passwordChangeToken: 'pct-1', requestId: 'r-1' } }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', fetch: fetchMock });

    const error = await api.auth.login({ email: 'kofi@northwind.example', password: 'Temp-pass-1!' }).catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 403, code: 'FIRST_LOGIN_PASSWORD_CHANGE_REQUIRED', details: { passwordChangeToken: 'pct-1' } });
  });

  it('members.aliases.list reads one person’s aliases with their count', async () => {
    const alias = { _id: 'a-1', address: 'billing@northwind.example', domain: 'northwind.example', createdAt: '2026-12-01T10:00:00.000Z' };
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: [alias], meta: { page: 1, limit: 30, total: 1, totalPages: 1, nextPage: null, previousPage: null } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    const page = await api.tenants.members.aliases.list('m/1', { limit: 30 });

    expect(page.items).toEqual([alias]);
    expect(page.meta.total).toBe(1);
    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/api/v1/admin/members/m%2F1/aliases?limit=30');
  });

  it('marks the 402 an organisation gets before its trial starts, so the console can send the administrator to billing', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(402, { success: false, error: { code: 'SUBSCRIPTION_REQUIRED', message: 'Start your free trial to set up your organisation' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    const error = await api.tenants.dashboard().catch((e: unknown) => e);

    expect(isSubscriptionRequired(error)).toBe(true);
    expect(error).toMatchObject({ status: 402, code: SUBSCRIPTION_REQUIRED, isSubscriptionRequired: true });
    expect(isSubscriptionRequired(new ApiError({ status: 403, code: 'FORBIDDEN', message: 'no' }))).toBe(false);
    expect(isSubscriptionRequired(new Error('x'))).toBe(false);
  });

  it('adds a domain with its verification method and keeps the record the answer carries', async () => {
    const added = { domain: { _id: 'd-2', domain: 'studio.example', method: 'TXT', status: 'pending', isPrimary: false }, verificationToken: 'tok', instructions: { method: 'TXT', host: '@', value: 'worksync-site-verification=tok', ttlSeconds: 3600 } };
    const fetchMock = vi.fn().mockResolvedValue(json(201, { success: true, data: added }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(api.tenants.domains.add({ domain: 'studio.example', method: 'TXT', autoProvisionMode: 'off' })).resolves.toEqual(added);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://api.test/api/v1/admin/domains');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ domain: 'studio.example', method: 'TXT', autoProvisionMode: 'off' });
  });

  it.each([
    ['countries', (api: ReturnType<typeof createApiClient>) => api.reference.countries(), '/api/v1/countries/public'],
    ['states', (api: ReturnType<typeof createApiClient>) => api.reference.states('NG'), '/api/v1/countries/public/NG/states'],
    ['cities', (api: ReturnType<typeof createApiClient>) => api.reference.cities('NG', 'LA'), '/api/v1/countries/public/NG/states/LA/cities'],
  ] as const)('reference.%s asks for its list without a session', async (_, call, path) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: [{ name: 'Nigeria' }] }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(call(api)).resolves.toEqual([{ name: 'Nigeria' }]);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBeUndefined();
  });

  const assertion: AuthenticationResponseJSON = { id: 'cred-1', rawId: 'cred-1', type: 'public-key', response: { clientDataJSON: 'cd', authenticatorData: 'ad', signature: 'sig', userHandle: 'uh' }, clientExtensionResults: {} };
  const attestation: RegistrationResponseJSON = { id: 'cred-1', rawId: 'cred-1', type: 'public-key', response: { clientDataJSON: 'cd', attestationObject: 'ao', transports: ['internal'] }, clientExtensionResults: {} };

  it.each([
    ['authenticateBegin', (api: ReturnType<typeof createApiClient>) => api.auth.passkeys.authenticateBegin({ email: 'amara@northwind.example' }), '/api/v1/auth/passkey/authenticate/begin', { email: 'amara@northwind.example' }, false],
    ['authenticateFinish', (api: ReturnType<typeof createApiClient>) => api.auth.passkeys.authenticateFinish({ challengeToken: 'pk-1', response: assertion }), '/api/v1/auth/passkey/authenticate/finish', { challengeToken: 'pk-1', response: assertion }, false],
    ['registerBegin', (api: ReturnType<typeof createApiClient>) => api.auth.passkeys.registerBegin(), '/api/v1/auth/passkey/register/begin', undefined, true],
    ['registerFinish', (api: ReturnType<typeof createApiClient>) => api.auth.passkeys.registerFinish({ challengeToken: 'pk-2', response: attestation }), '/api/v1/auth/passkey/register/finish', { challengeToken: 'pk-2', response: attestation }, true],
  ] as const)('auth.passkeys.%s posts to its endpoint, with a session only when it needs one', async (_, call, path, body, signedIn) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: { ok: true } }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(call(api)).resolves.toEqual({ ok: true });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe('POST');
    expect(init.body === undefined ? undefined : JSON.parse(init.body)).toEqual(body);
    expect(init.headers.Authorization).toBe(signedIn ? 'Bearer token-1' : undefined);
  });

  type Client = ReturnType<typeof createApiClient>;
  it.each([
    ['me.security', (api: Client) => api.me.security(), 'GET', '/api/v1/me/security', undefined],
    ['me.changePassword', (api: Client) => api.me.changePassword({ currentPassword: 'old', newPassword: 'New-one-42!', revokeOtherSessions: true }), 'PUT', '/api/v1/me/password', { currentPassword: 'old', newPassword: 'New-one-42!', revokeOtherSessions: true }],
    ['me.confirm.password', (api: Client) => api.me.confirm.password({ password: 'secret' }), 'POST', '/api/v1/me/confirm', { password: 'secret' }],
    ['me.confirm.passkeyBegin', (api: Client) => api.me.confirm.passkeyBegin(), 'POST', '/api/v1/me/confirm/passkey/begin', undefined],
    ['me.confirm.passkeyFinish', (api: Client) => api.me.confirm.passkeyFinish({ challengeToken: 'c-1', response: assertion }), 'POST', '/api/v1/me/confirm/passkey/finish', { challengeToken: 'c-1', response: assertion }],
    ['me.mfa.totpEnrol', (api: Client) => api.me.mfa.totpEnrol(), 'POST', '/api/v1/me/mfa/totp/enrol', undefined],
    ['me.mfa.totpConfirm', (api: Client) => api.me.mfa.totpConfirm({ code: '123456' }), 'POST', '/api/v1/me/mfa/totp/confirm', { code: '123456' }],
    ['me.mfa.regenerateBackupCodes', (api: Client) => api.me.mfa.regenerateBackupCodes({ code: '123456' }), 'POST', '/api/v1/me/mfa/backup-codes/regenerate', { code: '123456' }],
    ['me.mfa.disableTotp', (api: Client) => api.me.mfa.disableTotp({ code: '123456' }), 'DELETE', '/api/v1/me/mfa/totp', { code: '123456' }],
    ['auth.passkeys.remove', (api: Client) => api.auth.passkeys.remove('cred/1'), 'DELETE', '/api/v1/auth/passkey/cred%2F1', undefined],
    ['auth.revokeOtherSessions', (api: Client) => api.auth.revokeOtherSessions(), 'POST', '/api/v1/auth/sessions/revoke-others', undefined],
    ['auth.devices.list', (api: Client) => api.auth.devices.list(), 'GET', '/api/v1/auth/devices', undefined],
    ['auth.devices.remove', (api: Client) => api.auth.devices.remove('client-1'), 'DELETE', '/api/v1/auth/devices/client-1', undefined],
  ] as const)('%s calls its security route as the signed-in person', async (_, call, method, path, body) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: { ok: true } }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(call(api)).resolves.toEqual({ ok: true });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://api.test${path}`);
    expect(init.method).toBe(method);
    expect(init.body === undefined ? undefined : JSON.parse(init.body)).toEqual(body);
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it('does not refresh or resend when a signed-in request is refused for its own reasons, such as a wrong code', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(401, { success: false, code: 'INVALID_TOKEN', message: 'Invalid or expired phone verification code' }));
    const refreshSession = vi.fn().mockResolvedValue(true);
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', refreshSession, fetch: fetchMock });

    await expect(api.me.recovery.verifyPhone({ code: 'wrong1' })).rejects.toMatchObject({ status: 401, code: 'INVALID_TOKEN' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it('does not refresh on a 401 that carries no code at all', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 401 }));
    const refreshSession = vi.fn().mockResolvedValue(true);
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', refreshSession, fetch: fetchMock });

    await expect(api.me.get()).rejects.toMatchObject({ status: 401 });
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it('surfaces a taken address from register with its backend code', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(409, { success: false, code: 'EMAIL_ALREADY_EXISTS', message: 'An account with this email already exists' }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', fetch: fetchMock });

    await expect(api.auth.register({ email: 'amara@yahel.example', firstName: 'Amara', lastName: '', dateOfBirth: '1994-03-14T00:00:00.000Z', password: 'Sunrise-over-Lekki-94' })).rejects.toMatchObject({ status: 409, code: 'EMAIL_ALREADY_EXISTS' });
  });

  it('surfaces a refused second-step code with its backend code', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(401, { success: false, code: 'MFA_INVALID', message: 'Invalid or expired MFA code' }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', fetch: fetchMock });

    await expect(api.auth.mfaChallenge({ challengeToken: 'c-1', code: '000000' })).rejects.toMatchObject({ status: 401, code: 'MFA_INVALID' });
  });

  it('says how long to wait when a refusal carries Retry-After, as seconds or as a date', async () => {
    const refused = (retryAfter: string) => new Response(JSON.stringify({ success: false, error: { code: 'BAD_REQUEST', message: 'ThrottlerException: Too Many Requests' } }), { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': retryAfter } });
    const fetchMock = vi.fn().mockResolvedValueOnce(refused('42')).mockResolvedValueOnce(refused(new Date(Date.now() + 90_000).toUTCString())).mockResolvedValueOnce(json(429, { success: false, code: 'TOO_MANY_REQUESTS' }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', fetch: fetchMock });
    const login = () => api.auth.login({ email: 'amara@northwind.example', password: 'x' }).catch((error: unknown) => error);

    expect(await login()).toMatchObject({ status: 429, retryAfter: 42 });
    const dated = (await login()) as { retryAfter: number };
    expect(dated.retryAfter).toBeGreaterThan(85);
    expect(dated.retryAfter).toBeLessThanOrEqual(90);
    expect(await login()).toMatchObject({ status: 429, retryAfter: undefined });
  });

  it('registers a business with everything the backend asks for, and answers with the workspace', async () => {
    const created = { message: 'ok', identity: { id: 'i1', email: 'amara@northwind.example', emailVerified: false }, tenant: { id: 't1', slug: 'northwind-studio', displayName: 'Northwind Studio', status: 'pending_setup' }, domain: { domain: 'northwind.example', status: 'pending' } };
    const fetchMock = vi.fn().mockResolvedValue(json(201, { success: true, data: created }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', fetch: fetchMock });
    const body = { email: 'amara@northwind.example', password: 'Northwind Lagos 2026!', firstName: 'Amara', lastName: 'Okafor', businessName: 'Northwind Studio', slug: 'northwind-studio', country: { name: 'Nigeria', code: 'NG', currency: 'NGN' }, dateOfBirth: '1994-03-14T00:00:00.000Z', employeeCount: 10, domain: 'northwind.example' };

    await expect(api.auth.registerBusiness(body)).resolves.toEqual(created);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://api.test/api/v1/auth/register-business');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual(body);
    expect(new Headers(init.headers).has('Authorization')).toBe(false);
  });

  it('surfaces a claimed domain with its backend code', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(409, { success: false, code: 'DOMAIN_CONFLICT', message: 'This domain is already claimed by another organization' }));
    const api = createApiClient({ baseUrl: 'http://api.test/api', fetch: fetchMock });

    await expect(api.auth.registerBusiness({} as never)).rejects.toMatchObject({ status: 409, code: 'DOMAIN_CONFLICT' });
  });

  it('never passes on a wait longer than a day, and ignores a Retry-After that is not a time', async () => {
    const refused = (retryAfter: string) => new Response(JSON.stringify({ success: false, error: { code: 'BAD_REQUEST', message: 'x' } }), { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': retryAfter } });
    const headers = ['999999999999999999999999', new Date(Date.now() + 400 * 86_400_000).toUTCString(), 'soon', '-5', '0', '1e9', new Date(Date.now() - 60_000).toUTCString()];
    const fetchMock = vi.fn();
    headers.forEach((header) => fetchMock.mockResolvedValueOnce(refused(header)));
    const api = createApiClient({ baseUrl: 'http://api.test/api', fetch: fetchMock });
    const login = () => api.auth.login({ email: 'amara@northwind.example', password: 'x' }).catch((error: unknown) => error as { retryAfter?: number });
    const waits: unknown[] = [];
    for (let asked = 0; asked < headers.length; asked += 1) waits.push(((await login()) as { retryAfter?: number }).retryAfter);

    expect(waits).toEqual([MAX_RETRY_AFTER, MAX_RETRY_AFTER, undefined, undefined, undefined, undefined, undefined]);
  });

  it('answers with the refresh failure itself when refreshing the session rejects', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(401, { success: false, code: 'SESSION_EXPIRED' }));
    const reuse = new ApiError({ status: 401, code: 'TOKEN_REUSE_DETECTED', message: 'revoked' });
    const api = createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', refreshSession: () => Promise.reject(reuse), fetch: fetchMock });

    await expect(api.me.get()).rejects.toBe(reuse);
  });
});

describe('isPhoneRequired', () => {
  it('tells a phone challenge from a session or a second step', () => {
    expect(isPhoneRequired({ phoneRequired: true, challengeToken: 'pc-1' })).toBe(true);
    expect(isPhoneRequired({ mfaRequired: true, challengeToken: 'c-1' })).toBe(false);
    expect(isPhoneRequired({ accessToken: 'a', expiresIn: 3600, slot: 0, handle: 'h' })).toBe(false);
  });
});

const counts = { all: 3, owners: 1, managers: 0, members: 2, external: 1, groups: 1 };
const access = { owners: true, managers: true, members: true, entireOrg: false, external: false };

/** Calls one method with a mocked server and returns what it answered and the request it sent. */
async function sent<T>(call: (fetchMock: typeof fetch) => Promise<T>, response: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(json(status, response));
  const answer = await call(fetchMock);
  const [url, init] = fetchMock.mock.calls[0]!;
  const address = new URL(url);
  return { answer, path: address.pathname, query: Object.fromEntries(address.searchParams), method: init.method as string, body: init.body === undefined ? undefined : JSON.parse(init.body), authorization: init.headers.Authorization as string | undefined };
}

const adminWith = (fetchMock: typeof fetch) => adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });
const baseWith = (fetchMock: typeof fetch) => createApiClient({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

describe('admin client: group members, Inspect groups, audience apps and units', () => {
  it('groups.members.list sends every filter and the scope, and keeps the chip counts beside the paging', async () => {
    const items = [{ subject: 'user:g-2', kind: 'user', memberId: 'm-2', name: 'Kofi Asante', email: 'kofi@northwind.example', role: 'owner', isExternal: false, isFormerMember: false, delivery: 'each', via: null }];
    const meta = { page: 2, limit: 20, total: 21, totalPages: 2, nextPage: null, previousPage: 1, counts };
    const request = await sent((f) => adminWith(f).tenants.groups.members.list('g-1', { search: 'kofi', role: 'owner', kind: 'user', isExternal: false, scope: 'all', order: 'DESC', page: 2, limit: 20 }), { success: true, data: items, meta: { ...meta, requestId: 'r-1' } });

    expect(request.answer).toEqual({ items, meta });
    expect(request.answer.meta.counts.external).toBe(1);
    expect(request).toMatchObject({ method: 'GET', path: '/api/v1/admin/groups/g-1/members', query: { search: 'kofi', role: 'owner', kind: 'user', isExternal: 'false', scope: 'all', order: 'DESC', page: '2', limit: '20' }, authorization: 'Bearer token-1' });
  });

  it('groups.members.list in cursor mode passes the cursor on and keeps the counts', async () => {
    const request = await sent((f) => adminWith(f).tenants.groups.members.list('g-1', { paginationMode: 'cursor', cursor: 'c-1' }), { success: true, data: [], meta: { limit: 50, nextCursor: 'c-2', hasMore: true, counts, requestId: 'r-1' } });

    expect(request.answer).toEqual({ items: [], meta: { limit: 50, nextCursor: 'c-2', hasMore: true, counts } });
    expect(request.query).toEqual({ paginationMode: 'cursor', cursor: 'c-1' });
  });

  it('groups.members.add posts the addresses and answers with what was added, already there and skipped', async () => {
    const data = { dryRun: false, added: [{ email: 'sam@outside.example', subject: 'external:sam@outside.example', kind: 'external', role: 'member', isExternal: true, delivery: 'each' }], alreadyMember: ['kofi@northwind.example'], skipped: [{ email: 'nobody@northwind.example', reason: 'NOT_FOUND' }] };
    const request = await sent((f) => adminWith(f).tenants.groups.members.add('g-1', [{ email: 'sam@outside.example' }, { email: 'kofi@northwind.example', role: 'manager', delivery: 'digest' }]), { success: true, data });

    expect(request.answer).toEqual(data);
    expect(request).toMatchObject({ method: 'POST', path: '/api/v1/admin/groups/g-1/members', query: {}, body: { members: [{ email: 'sam@outside.example' }, { email: 'kofi@northwind.example', role: 'manager', delivery: 'digest' }] }, authorization: 'Bearer token-1' });
  });

  it('groups.members.add asks for a dry run in the query when told to', async () => {
    const request = await sent((f) => adminWith(f).tenants.groups.members.add('g-1', [{ email: 'sam@outside.example' }], { dryRun: true }), { success: true, data: { dryRun: true, added: [], alreadyMember: [], skipped: [] } });

    expect(request).toMatchObject({ method: 'POST', path: '/api/v1/admin/groups/g-1/members', query: { dryRun: 'true' }, body: { members: [{ email: 'sam@outside.example' }] } });
  });

  it('groups.members.update patches one member, its subject encoded since a group subject carries #', async () => {
    const data = { subject: 'group:g-2#member', kind: 'group', role: 'member', delivery: 'none' };
    const request = await sent((f) => adminWith(f).tenants.groups.members.update('g-1', 'group:g-2#member', { delivery: 'none' }), { success: true, data });

    expect(request.answer).toEqual(data);
    expect(request).toMatchObject({ method: 'PATCH', path: '/api/v1/admin/groups/g-1/members/group%3Ag-2%23member', body: { delivery: 'none' }, authorization: 'Bearer token-1' });
  });

  it('groups.members.remove posts the subjects to bulk-remove', async () => {
    const data = { removed: ['user:g-2'], notMember: ['external:sam@outside.example'] };
    const request = await sent((f) => adminWith(f).tenants.groups.members.remove('g-1', ['user:g-2', 'external:sam@outside.example']), { success: true, data });

    expect(request.answer).toEqual(data);
    expect(request).toMatchObject({ method: 'POST', path: '/api/v1/admin/groups/g-1/members/bulk-remove', body: { subjects: ['user:g-2', 'external:sam@outside.example'] } });
  });

  it('groups.members.membership asks whether a person is in the group, with the scope only when given', async () => {
    const data = { isMember: true, how: { via: { _id: 'g-2', name: 'Design' } }, role: 'member' };
    const direct = await sent((f) => adminWith(f).tenants.groups.members.membership('g-1', 'm-2', 'direct'), { success: true, data });
    const any = await sent((f) => adminWith(f).tenants.groups.members.membership('g-1', 'm-2'), { success: true, data });

    expect(direct.answer).toEqual(data);
    expect(direct).toMatchObject({ method: 'GET', path: '/api/v1/admin/groups/g-1/members/m-2/membership', query: { scope: 'direct' }, authorization: 'Bearer token-1' });
    expect(any.query).toEqual({});
  });

  it('members.groups lists the groups a person is in, with the scope and paging', async () => {
    const items = [{ group: { _id: 'g-1', name: 'Engineering', email: 'engineering@northwind.example' }, how: 'direct', role: 'owner' }];
    const meta = { page: 1, limit: 20, total: 1, totalPages: 1, nextPage: null, previousPage: null };
    const request = await sent((f) => adminWith(f).tenants.members.groups('m-2', { search: 'eng', scope: 'all', limit: 20 }), { success: true, data: items, meta });

    expect(request.answer).toEqual({ items, meta });
    expect(request).toMatchObject({ method: 'GET', path: '/api/v1/admin/members/m-2/groups', query: { search: 'eng', scope: 'all', limit: '20' }, authorization: 'Bearer token-1' });
  });

  it('groups.list filters by outside members', async () => {
    const request = await sent((f) => adminWith(f).tenants.groups.list({ hasExternal: true }), { success: true, data: [{ _id: 'g-1', memberCount: 4, externalCount: 1 }], meta: { page: 1, limit: 20, total: 1, totalPages: 1, nextPage: null, previousPage: null } });

    expect(request.query).toEqual({ hasExternal: 'true' });
  });

  it('groups.create sends the first owners and the access settings with the group', async () => {
    const body = { name: 'Engineering', emailLocalPart: 'engineering', emailDomain: 'northwind.example', owners: ['m-1', 'm-2'], accessSettings: { contactOwners: access, viewConversations: access, post: access, viewMembers: access, manageMembers: access }, joinPolicy: 'anyone_can_ask' as const, allowExternalMembers: true, allowUserInviteExternal: false };
    const data = { _id: 'g-1', name: 'Engineering', memberCount: 2, externalCount: 0 };
    const request = await sent((f) => adminWith(f).tenants.groups.create(body), { success: true, data });

    expect(request.answer).toEqual(data);
    expect(request).toMatchObject({ method: 'POST', path: '/api/v1/admin/groups', body });
  });

  it('audiences.setApp turns an app on with PUT and answers with the audience', async () => {
    const data = { _id: 'ta-1', name: 'Team leads', isDefault: false, memberCount: 3, usedIn: ['drive'] };
    const request = await sent((f) => adminWith(f).tenants.audiences.setApp('ta-1', 'drive', true), { success: true, data });

    expect(request.answer).toEqual(data);
    expect(request).toMatchObject({ method: 'PUT', path: '/api/v1/admin/target-audiences/ta-1/apps/drive', body: { on: true }, authorization: 'Bearer token-1' });
  });

  it('a unit that is not empty is refused with the people and units still in it', async () => {
    const meta = { requestId: 'r-1', people: 2, subUnits: [{ _id: 'ou-3', name: 'Ikeja' }] };
    const fetchMock = vi.fn().mockResolvedValue(json(422, { success: false, error: { code: OU_NOT_EMPTY, message: "Can't delete Lagos office yet." }, meta }));

    const error = await adminWith(fetchMock).tenants.units.remove('ou-2').catch((e: unknown) => e);

    expect(isUnitNotEmpty(error)).toBe(true);
    if (!isUnitNotEmpty(error)) throw error;
    expect(error.details).toEqual({ people: 2, subUnits: [{ _id: 'ou-3', name: 'Ikeja' }] });
    expect(isUnitNotEmpty(new ApiError({ status: 422, code: 'OU_GUEST_NO_CHILDREN', message: 'No' }))).toBe(false);
  });
});

describe('createApiClient groups', () => {
  const can = { contactOwners: true, viewConversations: true, post: true, viewMembers: true, manageMembers: false, join: false, askToJoin: false, leave: true, inviteExternal: false };
  const group = { _id: 'g-1', name: 'Engineering', email: 'engineering@northwind.example', labels: ['mailing'] };
  const page = { page: 1, limit: 20, total: 1, totalPages: 1, nextPage: null, previousPage: null };

  it.each([
    ['mine', (api: ReturnType<typeof createApiClient>) => api.groups.mine({ search: 'eng', scope: 'all', limit: 20 }), '/api/v1/groups/mine', { search: 'eng', scope: 'all', limit: '20' }, [{ group, role: 'member', how: { via: { _id: 'g-2', name: 'Design' } }, can }]],
    ['find', (api: ReturnType<typeof createApiClient>) => api.groups.find({ search: 'eng', page: 2 }), '/api/v1/groups', { search: 'eng', page: '2' }, [{ group, isMember: false, role: null, can }]],
    ['members.list', (api: ReturnType<typeof createApiClient>) => api.groups.members.list('g-1', { role: 'owner', isExternal: true }), '/api/v1/groups/g-1/members', { role: 'owner', isExternal: 'true' }, [{ subject: 'user:g-2', role: 'owner' }]],
    ['joinRequests.list', (api: ReturnType<typeof createApiClient>) => api.groups.joinRequests.list('g-1', { limit: 20 }), '/api/v1/groups/g-1/join-requests', { limit: '20' }, [{ requestId: 'gi-3', memberId: 'm-3', name: 'Ada', email: 'ada@northwind.example', message: null, requestedAt: '2026-12-01T10:00:00.000Z' }]],
  ] as const)('groups.%s lists as the signed-in person, with the query and the paging', async (_, call, path, query, items) => {
    const request = await sent<unknown>((f) => call(baseWith(f)), { success: true, data: items, meta: { ...page, requestId: 'r-1' } });

    expect(request.answer).toEqual({ items, meta: page });
    expect(request).toMatchObject({ method: 'GET', path, query, authorization: 'Bearer token-1' });
  });

  it.each([
    ['get', (api: ReturnType<typeof createApiClient>) => api.groups.get('g-1'), 'GET', '/api/v1/groups/g-1', {}, undefined, { group, isMember: true, role: 'member', how: 'direct', memberCount: 12, can }],
    ['members.add', (api: ReturnType<typeof createApiClient>) => api.groups.members.add('g-1', [{ email: 'ada@northwind.example' }], { dryRun: true }), 'POST', '/api/v1/groups/g-1/members', { dryRun: 'true' }, { members: [{ email: 'ada@northwind.example' }] }, { dryRun: true, added: [], alreadyMember: [], skipped: [] }],
    ['members.remove', (api: ReturnType<typeof createApiClient>) => api.groups.members.remove('g-1', ['user:g-2']), 'POST', '/api/v1/groups/g-1/members/bulk-remove', {}, { subjects: ['user:g-2'] }, { removed: ['user:g-2'], notMember: [] }],
    ['join', (api: ReturnType<typeof createApiClient>) => api.groups.join('g-1'), 'POST', '/api/v1/groups/g-1/join', {}, undefined, { role: 'member' }],
    ['requestToJoin', (api: ReturnType<typeof createApiClient>) => api.groups.requestToJoin('g-1', 'I run the design reviews'), 'POST', '/api/v1/groups/g-1/join-requests', {}, { message: 'I run the design reviews' }, { requested: true }],
    ['joinRequests.approve', (api: ReturnType<typeof createApiClient>) => api.groups.joinRequests.approve('g-1', 'gi-3'), 'POST', '/api/v1/groups/g-1/join-requests/gi-3/approve', {}, undefined, { role: 'member' }],
    ['joinRequests.decline', (api: ReturnType<typeof createApiClient>) => api.groups.joinRequests.decline('g-1', 'gi-3'), 'POST', '/api/v1/groups/g-1/join-requests/gi-3/decline', {}, undefined, null],
    ['leave', (api: ReturnType<typeof createApiClient>) => api.groups.leave('g-1'), 'POST', '/api/v1/groups/g-1/leave', {}, undefined, null],
    ['updateMe', (api: ReturnType<typeof createApiClient>) => api.groups.updateMe('g-1', { delivery: 'digest' }), 'PATCH', '/api/v1/groups/g-1/me', {}, { delivery: 'digest' }, { delivery: 'digest' }],
  ] as const)('groups.%s sends %s as the signed-in person and answers with what the server says', async (_, call, method, path, query, body, data) => {
    const request = await sent<unknown>((f) => call(baseWith(f)), { success: true, data });

    expect(request.answer).toEqual(data);
    expect(request).toMatchObject({ method, path, query, body, authorization: 'Bearer token-1' });
  });

  it('groups.requestToJoin without a message sends an empty body', async () => {
    const request = await sent((f) => baseWith(f).groups.requestToJoin('g-1'), { success: true, data: { requested: true } }, 202);

    expect(request.body).toEqual({});
  });
});

describe('admin client: buildings and resources', () => {
  const building = { _id: 'b-1', tenant: 't-1', name: 'Lagos HQ', code: 'LOS-HQ', description: null, location: { country: 'NG', countryName: 'Nigeria', state: 'LA', stateName: 'Lagos', city: 'Lekki', street: null, area: null, postalCode: null, pin: null }, timeZone: 'Africa/Lagos', floors: [{ _id: 'f-1', name: 'Ground floor' }], resourceCount: 4, createdAt: '2026-12-07T10:00:00.000Z', updatedAt: '2026-12-07T10:00:00.000Z' };
  const resource = { _id: 'r-1', tenant: 't-1', category: 'meeting_space', name: 'Lagoon', type: 'Meeting room', location: { building: { _id: 'b-1', name: 'Lagos HQ', code: 'LOS-HQ', location: null }, floor: { _id: 'f-1', name: 'Floor 2' }, section: 'East wing' }, capacity: 8, features: [], description: null, adminNote: null, booking: { bookers: [{ type: 'organisation' }], maxDuration: null }, calendarName: 'Lagos HQ-2-East wing-Lagoon (8)', email: 'lagoon.los-hq.northwind@resource.yahel.example', createdAt: '2026-12-07T10:00:00.000Z', updatedAt: '2026-12-07T10:00:00.000Z' };
  const page = { page: 1, limit: 20, total: 1, totalPages: 1, nextPage: null, previousPage: null };
  const report = { dryRun: true, summary: { created: 0, updated: 1, unchanged: 0, skipped: 0 }, rows: [{ row: 1, status: 'updated', key: 'LOS-HQ / Lagoon', id: 'r-1', changes: [{ field: 'capacity', from: 8, to: 10 }] }] };
  const settings = { _id: 's-1', tenant: 't-1', release: { enabled: true, noCheckInAfterMinutes: 10, noCheckIn: true, releaseDeclinedRecurring: true, emailOrganiser: true, neverRelease: [] }, limits: { maxDuration: '4h', horizon: '6m' }, newResourceAccess: 'everyone', createdAt: '2026-12-07T10:00:00.000Z', updatedAt: '2026-12-07T10:00:00.000Z' };
  const csvFile = () => new Blob(['Name,Kind\nLagoon,meeting_space\n'], { type: 'text/csv' });

  it('buildings.list sends the search, the places and the address filter, and keeps the missing-address count', async () => {
    const meta = { ...page, missingAddressCount: 2 };
    const request = await sent((f) => adminWith(f).tenants.buildings.list({ search: 'lag', countries: ['NG', 'GH'], states: ['NG-LA'], hasAddress: false, sort: 'name', order: 'ASC', limit: 20 }), { success: true, data: [building], meta: { ...meta, requestId: 'r-1' } });

    expect(request.answer).toEqual({ items: [building], meta });
    expect(request.answer.meta.missingAddressCount).toBe(2);
    expect(request).toMatchObject({ method: 'GET', path: '/api/v1/admin/buildings', query: { search: 'lag', countries: 'NG,GH', states: 'NG-LA', hasAddress: 'false', sort: 'name', order: 'ASC', limit: '20' }, authorization: 'Bearer token-1' });
  });

  it('every Buildings and resources route the client calls is in the API description, and none is planned any more', () => {
    const served = (path: string, method: string) => Boolean((spec.paths as Record<string, Record<string, unknown> | undefined>)[path]?.[method]);

    for (const [path, method] of [
      ['/api/v1/admin/buildings', 'get'],
      ['/api/v1/admin/buildings/import', 'post'],
      ['/api/v1/admin/buildings/import/template', 'get'],
      ['/api/v1/admin/buildings/export', 'get'],
      ['/api/v1/admin/resources', 'get'],
      ['/api/v1/admin/resources/by-building', 'get'],
      ['/api/v1/admin/resources/counts', 'get'],
      ['/api/v1/admin/resources/import', 'post'],
      ['/api/v1/admin/resources/import/template', 'get'],
      ['/api/v1/admin/resources/export', 'get'],
      ['/api/v1/admin/resources/{resourceId}', 'patch'],
      ['/api/v1/admin/resource-features', 'get'],
      ['/api/v1/admin/resource-features/{featureId}', 'delete'],
      ['/api/v1/admin/room-settings', 'patch'],
      ['/api/v1/reference/platform-config', 'get'],
    ] as const)
      expect(served(path, method), `${method} ${path}`).toBe(true);
    for (const path of ['/api/v1/admin/resources/{resourceId}/booking-rules', '/api/v1/admin/resources/{resourceId}/external-bookers']) expect(spec.paths).not.toHaveProperty(path);
  });

  it('an upload sends the file as multipart, with the auth header, the client header and no JSON content type, and answers with the report', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: report }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });
    const file = csvFile();

    await expect(api.tenants.resources.import(file, { dryRun: true })).resolves.toEqual(report);
    await api.tenants.buildings.import(file, { dryRun: false });

    const [dryUrl, dry] = fetchMock.mock.calls[0]!;
    const [realUrl] = fetchMock.mock.calls[1]!;
    expect(dryUrl).toBe('http://api.test/api/v1/admin/resources/import?dryRun=true');
    expect(realUrl).toBe('http://api.test/api/v1/admin/buildings/import');
    expect(dry.method).toBe('POST');
    expect(dry.body).toBeInstanceOf(FormData);
    expect((dry.body as FormData).get('file')).toBeInstanceOf(Blob);
    expect(dry.headers).toMatchObject({ Authorization: 'Bearer token-1', 'X-Yahel-Client': 'web' });
    expect(dry.headers).not.toHaveProperty('Content-Type');
  });

  it('an upload refused whole is an ApiError with the server’s details; a session that ran out is refreshed and the file sent again', async () => {
    const refreshSession = vi.fn().mockResolvedValue(true);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401, { success: false, error: { code: 'SESSION_EXPIRED', message: 'x' } }))
      .mockResolvedValueOnce(json(422, { success: false, error: { code: 'VALIDATION_ERROR', message: 'The file is missing required columns' }, meta: { missingHeaders: ['Name'], requestId: 'r-2' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', refreshSession, fetch: fetchMock });

    await expect(api.tenants.resources.import(csvFile(), { dryRun: true })).rejects.toMatchObject({ status: 422, code: 'VALIDATION_ERROR', details: { missingHeaders: ['Name'] } });
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[1]![1].body).toBeInstanceOf(FormData);
  });

  it('a download answers with the file and, where the browser may read it, its name; the export takes the list filters', async () => {
    const csv = (name: string | null) => new Response('\uFEFFName,Kind\r\n', { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', ...(name ? { 'Content-Disposition': `attachment; filename="${name}"` } : {}) } });
    const fetchMock = vi.fn().mockResolvedValueOnce(csv('resources-2026-12-10.csv')).mockResolvedValueOnce(csv(null));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    const file = await api.tenants.resources.export({ buildingIds: ['b-1'], hasBuilding: true, category: 'equipment' });
    expect(file.filename).toBe('resources-2026-12-10.csv');
    expect(await file.blob.text()).toContain('Name,Kind');
    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/api/v1/admin/resources/export?buildingIds=b-1&hasBuilding=true&category=equipment');
    expect(fetchMock.mock.calls[0]![1].headers.Authorization).toBe('Bearer token-1');

    await expect(api.tenants.buildings.template()).resolves.toMatchObject({ filename: null });
    expect(fetchMock.mock.calls[1]![0]).toBe('http://api.test/api/v1/admin/buildings/import/template');
  });

  it('a download that fails is read as any other refusal', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(403, { success: false, error: { code: 'FORBIDDEN', message: 'x' } }));
    const api = adminClientOf({ baseUrl: 'http://api.test/api', getAccessToken: () => 'token-1', fetch: fetchMock });

    await expect(api.tenants.resources.template()).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
  });

  it('reference.platformConfig asks without a token for the platform’s mail domains', async () => {
    const data = { emailDomain: 'yahel.example', resourceEmailDomain: 'resource.yahel.example' };
    const request = await sent((f) => adminWith(f).reference.platformConfig(), { success: true, data });

    expect(request).toMatchObject({ method: 'GET', path: '/api/v1/reference/platform-config', answer: data, authorization: undefined });
  });

  it('resourceFeatures.list is a paged list, sorted as asked', async () => {
    const feature = { _id: 'ft-1', tenant: 't-1', name: 'TV screen', type: 'other', usedBy: 2, createdAt: '2026-12-07T10:00:00.000Z', updatedAt: '2026-12-07T10:00:00.000Z' };
    const request = await sent((f) => adminWith(f).tenants.resourceFeatures.list({ sort: 'name', order: 'ASC', page: 2, limit: 100 }), { success: true, data: [feature], meta: { ...page, requestId: 'r-1' } });

    expect(request.answer).toEqual({ items: [feature], meta: page });
    expect(request).toMatchObject({ method: 'GET', path: '/api/v1/admin/resource-features', query: { sort: 'name', order: 'ASC', page: '2', limit: '100' } });
  });

  it('resources.list and resources.byBuilding send every filter as the backend reads them', async () => {
    const flat = await sent((f) => adminWith(f).tenants.resources.list({ search: 'board', category: 'meeting_space', buildingIds: ['b-1'], floorIds: ['f-1', 'f-2'], featureIds: [], sort: 'name', page: 2, limit: 50 }), { success: true, data: [resource], meta: { ...page, requestId: 'r-1' } });
    expect(flat.answer).toEqual({ items: [resource], meta: page });
    expect(flat).toMatchObject({ method: 'GET', path: '/api/v1/admin/resources', query: { search: 'board', category: 'meeting_space', buildingIds: 'b-1', floorIds: 'f-1,f-2', sort: 'name', page: '2', limit: '50' } });

    const groups = [{ building: { _id: 'b-1', name: 'Lagos HQ', code: 'LOS-HQ', location: building.location }, total: 4, resources: [resource] }];
    const grouped = await sent((f) => adminWith(f).tenants.resources.byBuilding({ countries: ['NG'], states: ['GH-AA'], perBuilding: 3, paginationMode: 'cursor', limit: 6 }), { success: true, data: groups, meta: { limit: 6, nextCursor: 'c-1', hasMore: true, requestId: 'r-1' } });
    expect(grouped.answer).toEqual({ items: groups, meta: { limit: 6, nextCursor: 'c-1', hasMore: true } });
    expect(grouped).toMatchObject({ path: '/api/v1/admin/resources/by-building', query: { countries: 'NG', states: 'GH-AA', perBuilding: '3', paginationMode: 'cursor', limit: '6' } });
  });

  it('resources.counts asks with the same filters and answers with the chips’ numbers', async () => {
    const data = { total: 5, byCategory: { all: 5, meetingSpaces: 4, equipment: 1 }, byFloor: [{ floorId: 'f-1', count: 2 }] };
    const request = await sent((f) => adminWith(f).tenants.resources.counts({ buildingIds: ['b-1'], search: 'lag' }), { success: true, data });

    expect(request.answer).toEqual(data);
    expect(request).toMatchObject({ method: 'GET', path: '/api/v1/admin/resources/counts', query: { buildingIds: 'b-1', search: 'lag' } });
  });

  it.each([
    ['buildings.locations', (api: AdminClient) => api.tenants.buildings.locations(), 'GET', '/api/v1/admin/buildings/locations', undefined, { buildingCount: 1, resourceCount: 4, countries: [], withoutAddress: [] }],
    ['buildings.get', (api: AdminClient) => api.tenants.buildings.get('b-1'), 'GET', '/api/v1/admin/buildings/b-1', undefined, building],
    ['buildings.create', (api: AdminClient) => api.tenants.buildings.create({ name: 'Lagos HQ', location: { country: 'NG', state: 'LA', city: 'Lekki' }, timeZone: 'Africa/Lagos', floors: [{ name: 'Ground floor' }] }), 'POST', '/api/v1/admin/buildings', { name: 'Lagos HQ', location: { country: 'NG', state: 'LA', city: 'Lekki' }, timeZone: 'Africa/Lagos', floors: [{ name: 'Ground floor' }] }, building],
    ['buildings.update', (api: AdminClient) => api.tenants.buildings.update('b-1', { floors: [{ _id: 'f-1', name: 'G' }, { name: 'Floor 1' }] }), 'PATCH', '/api/v1/admin/buildings/b-1', { floors: [{ _id: 'f-1', name: 'G' }, { name: 'Floor 1' }] }, building],
    ['buildings.remove', (api: AdminClient) => api.tenants.buildings.remove('b-1'), 'DELETE', '/api/v1/admin/buildings/b-1', undefined, null],
    ['resources.get', (api: AdminClient) => api.tenants.resources.get('r-1'), 'GET', '/api/v1/admin/resources/r-1', undefined, resource],
    ['resources.create', (api: AdminClient) => api.tenants.resources.create({ category: 'meeting_space', name: 'Creek', location: { building: 'b-1', floor: 'f-1' }, capacity: 6, features: ['ft-1'] }), 'POST', '/api/v1/admin/resources', { category: 'meeting_space', name: 'Creek', location: { building: 'b-1', floor: 'f-1' }, capacity: 6, features: ['ft-1'] }, resource],
    ['resources.update', (api: AdminClient) => api.tenants.resources.update('r-1', { capacity: 10 }), 'PATCH', '/api/v1/admin/resources/r-1', { capacity: 10 }, resource],
    ['resources.remove', (api: AdminClient) => api.tenants.resources.remove('r-1'), 'DELETE', '/api/v1/admin/resources/r-1', undefined, null],
    ['resources.update with who can book', (api: AdminClient) => api.tenants.resources.update('r-1', { booking: { bookers: [{ type: 'group', group: 'g-1' }, { type: 'person', email: 'ada@outside.example' }, { type: 'domain', domain: 'partner.example' }] } }), 'PATCH', '/api/v1/admin/resources/r-1', { booking: { bookers: [{ type: 'group', group: 'g-1' }, { type: 'person', email: 'ada@outside.example' }, { type: 'domain', domain: 'partner.example' }] } }, resource],
    ['resources.update with the longest booking', (api: AdminClient) => api.tenants.resources.update('r-1', { booking: { maxDuration: null } }), 'PATCH', '/api/v1/admin/resources/r-1', { booking: { maxDuration: null } }, resource],
    ['resourceFeatures.create', (api: AdminClient) => api.tenants.resourceFeatures.create({ name: 'Whiteboard', type: 'other' }), 'POST', '/api/v1/admin/resource-features', { name: 'Whiteboard', type: 'other' }, { _id: 'ft-2', name: 'Whiteboard', type: 'other', usedBy: 0 }],
    ['resourceFeatures.update', (api: AdminClient) => api.tenants.resourceFeatures.update('ft-2', { type: 'video_conferencing' }), 'PATCH', '/api/v1/admin/resource-features/ft-2', { type: 'video_conferencing' }, { _id: 'ft-2', name: 'Whiteboard', type: 'video_conferencing', usedBy: 0 }],
    ['resourceFeatures.remove', (api: AdminClient) => api.tenants.resourceFeatures.remove('ft-2'), 'DELETE', '/api/v1/admin/resource-features/ft-2', undefined, { removedFromResources: 2 }],
    ['roomSettings.get', (api: AdminClient) => api.tenants.roomSettings.get(), 'GET', '/api/v1/admin/room-settings', undefined, settings],
    ['roomSettings.update', (api: AdminClient) => api.tenants.roomSettings.update({ release: { enabled: true, noCheckInAfterMinutes: 5, noCheckIn: false, releaseDeclinedRecurring: true, emailOrganiser: false, neverRelease: ['r-1'] }, newResourceAccess: 'no_one' }), 'PATCH', '/api/v1/admin/room-settings', { release: { enabled: true, noCheckInAfterMinutes: 5, noCheckIn: false, releaseDeclinedRecurring: true, emailOrganiser: false, neverRelease: ['r-1'] }, newResourceAccess: 'no_one' }, settings],
  ] as const)('tenants.%s sends %s to the signed-in workspace and answers with what the server says', async (_, call, method, path, body, data) => {
    const request = await sent<unknown>((f) => call(adminWith(f)), { success: true, data });

    expect(request.answer).toEqual(data);
    expect(request).toMatchObject({ method, path, query: {}, body, authorization: 'Bearer token-1' });
  });
});

describe('admin client: directory settings', () => {
  const root = { _id: 'u-root', name: 'Northwind Studio' };
  const node = { _id: 'u-lagos', name: 'Lagos office', path: '/lagos', isRoot: false, isGuest: false, parent: root, hasOwnSetting: false, source: { type: 'organisation', unit: root, group: null } };
  const fields = { name: false, pron: true, photo: false, gender: false, pronouns: false, bday: true, intro: false, other: false, loc: true, disc: false };
  const unit = { unit: node, hasChildren: true, value: fields };
  const finance = { _id: 'g-fin', name: 'Finance', email: 'finance@northwind.example', isSecurity: true, memberCount: 1 };
  const entry = { group: finance, priority: 1, hasSetting: true, value: { groups: true, contacts: false } };
  const sharing = { contactSharing: false, addresses: 'all', contactsDirectory: 'people', externalApps: 'directory_and_basic_profile' };
  const directory = { _id: 'd-1', name: 'Leadership', groups: [{ _id: 'g-fin', name: 'Finance', email: 'finance@northwind.example' }], usedBy: [], createdAt: '2026-12-12T09:00:00.000Z', updatedAt: '2026-12-12T09:00:00.000Z' };
  const page = { page: 1, limit: 100, total: 1, totalPages: 1, nextPage: null, previousPage: null };

  it.each([
    ['overview', (api: AdminClient) => api.tenants.directorySettings.overview(), 'GET', '/api/v1/admin/directory-settings', undefined, { sharing, customDirectoryCount: 7 }],
    ['updateSharing', (api: AdminClient) => api.tenants.directorySettings.updateSharing({ contactSharing: true }), 'PATCH', '/api/v1/admin/directory-settings/sharing', { contactSharing: true }, { ...sharing, contactSharing: true }],
    ['setting(profile-editing).units', (api: AdminClient) => api.tenants.directorySettings.setting('profile-editing').units(), 'GET', '/api/v1/admin/directory-settings/profile-editing/units', undefined, [node]],
    ['setting(profile-editing).unit', (api: AdminClient) => api.tenants.directorySettings.setting('profile-editing').unit('u-lagos'), 'GET', '/api/v1/admin/directory-settings/profile-editing/units/u-lagos', undefined, unit],
    ['setting(profile-editing).setUnit', (api: AdminClient) => api.tenants.directorySettings.setting('profile-editing').setUnit('u-lagos', fields), 'PUT', '/api/v1/admin/directory-settings/profile-editing/units/u-lagos', { value: fields }, { ...unit, unit: { ...node, hasOwnSetting: true } }],
    ['setting(profile-editing).inheritPreview', (api: AdminClient) => api.tenants.directorySettings.setting('profile-editing').inheritPreview('u-lagos'), 'GET', '/api/v1/admin/directory-settings/profile-editing/units/u-lagos/inherit-preview', undefined, { unit: { _id: 'u-lagos', name: 'Lagos office' }, parent: root, hasOwnSetting: true, hasChildren: true, value: fields, parentValue: fields, changes: [{ field: 'other', from: true, to: false }] }],
    ['setting(profile-editing).inherit', (api: AdminClient) => api.tenants.directorySettings.setting('profile-editing').inherit('u-lagos'), 'DELETE', '/api/v1/admin/directory-settings/profile-editing/units/u-lagos', undefined, unit],
    ['setting(visibility).setUnit', (api: AdminClient) => api.tenants.directorySettings.setting('visibility').setUnit('u-design', { mode: 'custom', directory: 'd-1' }), 'PUT', '/api/v1/admin/directory-settings/visibility/units/u-design', { value: { mode: 'custom', directory: 'd-1' } }, { ...unit, value: { mode: 'custom', directory: 'd-1' } }],
    ['setting(contents).addGroup', (api: AdminClient) => api.tenants.directorySettings.setting('contents').addGroup('g-fin'), 'POST', '/api/v1/admin/directory-settings/contents/groups', { groupId: 'g-fin' }, { ...entry, hasSetting: false, value: null }],
    ['setting(contents).reorderGroups', (api: AdminClient) => api.tenants.directorySettings.setting('contents').reorderGroups(['g-sup', 'g-fin']), 'PUT', '/api/v1/admin/directory-settings/contents/groups/order', { groupIds: ['g-sup', 'g-fin'] }, [entry]],
    ['setting(contents).setGroup', (api: AdminClient) => api.tenants.directorySettings.setting('contents').setGroup('g-fin', { groups: true, contacts: true }), 'PUT', '/api/v1/admin/directory-settings/contents/groups/g-fin', { value: { groups: true, contacts: true } }, entry],
    ['setting(contents).removePreview', (api: AdminClient) => api.tenants.directorySettings.setting('contents').removePreview('g-fin'), 'GET', '/api/v1/admin/directory-settings/contents/groups/g-fin/remove-preview', undefined, { memberCount: 1, changes: [{ field: 'contacts', from: false, to: true, count: 1 }] }],
    ['setting(contents).removeGroup', (api: AdminClient) => api.tenants.directorySettings.setting('contents').removeGroup('g-fin'), 'DELETE', '/api/v1/admin/directory-settings/contents/groups/g-fin', undefined, null],
    ['setting(contents).user', (api: AdminClient) => api.tenants.directorySettings.setting('contents').user('m-amara'), 'GET', '/api/v1/admin/directory-settings/contents/users/m-amara', undefined, { member: { memberId: 'm-amara', displayName: 'Amara Okafor', email: 'amara@northwind.example', isGuest: false, unit: root }, value: entry.value, source: { type: 'group', unit: null, group: finance }, trace: [] }],
    ['customDirectories.create', (api: AdminClient) => api.tenants.customDirectories.create({ name: 'Leadership', groupIds: ['g-fin'] }), 'POST', '/api/v1/admin/directory-settings/custom-directories', { name: 'Leadership', groupIds: ['g-fin'] }, directory],
    ['customDirectories.update', (api: AdminClient) => api.tenants.customDirectories.update('d-1', { groupIds: ['g-fin', 'g-sup'] }), 'PATCH', '/api/v1/admin/directory-settings/custom-directories/d-1', { groupIds: ['g-fin', 'g-sup'] }, directory],
    ['customDirectories.remove', (api: AdminClient) => api.tenants.customDirectories.remove('d-1'), 'DELETE', '/api/v1/admin/directory-settings/custom-directories/d-1', undefined, null],
  ] as const)('tenants.%s sends %s to the backend’s route and answers with what the server says', async (_, call, method, path, body, data) => {
    const request = await sent<unknown>((f) => call(adminWith(f)), { success: true, data });

    expect(request.answer).toEqual(data);
    expect(request).toMatchObject({ method, path, query: {}, body, authorization: 'Bearer token-1' });
  });

  it('a setting’s groups and the custom directories are paged lists with a search', async () => {
    const groups = await sent((f) => adminWith(f).tenants.directorySettings.setting('profile-editing').groups({ search: 'fin', limit: 100 }), { success: true, data: [entry], meta: { ...page, requestId: 'r-1' } });
    expect(groups.answer).toEqual({ items: [entry], meta: page });
    expect(groups).toMatchObject({ method: 'GET', path: '/api/v1/admin/directory-settings/profile-editing/groups', query: { search: 'fin', limit: '100' } });

    const directories = await sent((f) => adminWith(f).tenants.customDirectories.list({ search: 'lead', limit: 100 }), { success: true, data: [directory], meta: { ...page, requestId: 'r-1' } });
    expect(directories.answer).toEqual({ items: [directory], meta: page });
    expect(directories).toMatchObject({ method: 'GET', path: '/api/v1/admin/directory-settings/custom-directories', query: { search: 'lead', limit: '100' } });
  });

  it('a directory in use is refused with the units that use it, read from the envelope’s meta', async () => {
    const refusal = await adminWith(vi.fn(async () => json(409, { success: false, error: { code: 'DIRECTORY_IN_USE', message: 'In use' }, meta: { units: [{ _id: 'u-design', name: 'Design team' }], requestId: 'r-2' } })) as unknown as typeof fetch)
      .tenants.customDirectories.remove('d-2')
      .catch((error: unknown) => error);

    expect(isDirectoryInUse(refusal)).toBe(true);
    expect((refusal as ApiError).details).toEqual({ units: [{ _id: 'u-design', name: 'Design team' }] });
  });

  it('every Directory settings route the client calls is in the API description', () => {
    const served = (path: string, method: string) => Boolean((spec.paths as Record<string, Record<string, unknown> | undefined>)[path]?.[method]);
    const base = '/api/v1/admin/directory-settings';

    for (const [path, method] of [
      [base, 'get'],
      [`${base}/sharing`, 'patch'],
      [`${base}/{setting}/units`, 'get'],
      [`${base}/{setting}/units/{unitId}`, 'get'],
      [`${base}/{setting}/units/{unitId}`, 'put'],
      [`${base}/{setting}/units/{unitId}`, 'delete'],
      [`${base}/{setting}/units/{unitId}/inherit-preview`, 'get'],
      [`${base}/{setting}/groups`, 'get'],
      [`${base}/{setting}/groups`, 'post'],
      [`${base}/{setting}/groups/order`, 'put'],
      [`${base}/{setting}/groups/{groupId}`, 'put'],
      [`${base}/{setting}/groups/{groupId}`, 'delete'],
      [`${base}/{setting}/groups/{groupId}/remove-preview`, 'get'],
      [`${base}/{setting}/users/{memberId}`, 'get'],
      [`${base}/custom-directories`, 'get'],
      [`${base}/custom-directories`, 'post'],
      [`${base}/custom-directories/{directoryId}`, 'patch'],
      [`${base}/custom-directories/{directoryId}`, 'delete'],
    ] as const)
      expect(served(path, method), `${method} ${path}`).toBe(true);
  });
});
