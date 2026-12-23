import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@yahel/api-client';
import type { ClientAccount } from '@yahel/api-client';
import type { Session } from '@yahel/auth';
import { describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { enterAccount, readChallenge } from './challenge-entry';

const account = (overrides: Partial<ClientAccount> = {}): ClientAccount => ({ handle: 'handle-0-amara', slot: 0, displayName: 'Amara Okafor', initials: 'AO', avatarUrl: null, email: 'amara@northwind.example', kind: 'personal', organisation: null, role: null, signedIn: true, ...overrides });
const challenge = { email: 'a***@northwind.example', methods: ['password', 'totp'], smsTo: null, passkeyOnThisDevice: false };
let ids = 0;

const setup = ({ accounts = [account()], handle = null as string | null, switches = true, read = vi.fn().mockResolvedValue(challenge) } = {}) => {
  const store = createStore(() => ({ status: handle ? 'signed-in' : 'signed-out', profile: null, slot: handle ? 0 : null, handle }));
  const request = vi.fn((_method: string, path: string) => (path.endsWith('{id}') ? read() : Promise.resolve(null)));
  // The client for the account's own slot: reads through it leave the tab where it is.
  const accountRequest = vi.fn((_method: string, path: string) => (path.endsWith('{id}') ? read() : Promise.resolve(null)));
  const clientFor = vi.fn().mockResolvedValue(switches ? { request: accountRequest, requestList: vi.fn() } : null);
  const session = { store, api: { request, requestList: vi.fn() }, clientFor, switchTo: vi.fn().mockResolvedValue(switches) } as unknown as Session & { switchTo: ReturnType<typeof vi.fn>; clientFor: ReturnType<typeof vi.fn> };
  const context = { session, queryClient: new QueryClient(), capabilities: { directory: { list: vi.fn().mockResolvedValue(accounts), remove: vi.fn() } }, passkeys: { isSupported: () => true } };
  return { context, session, read, request, accountRequest, search: { c: `challenge-${++ids}xx`, account: 'handle-0-amara' } };
};

describe('readChallenge', () => {
  it('reads the challenge as the account the link names without switching the tab to it', async () => {
    const { context, session, accountRequest, search } = setup();
    const entry = await readChallenge(context, search);
    expect(session.clientFor).toHaveBeenCalledWith(0, 'handle-0-amara');
    expect(accountRequest).toHaveBeenCalled();
    expect(session.switchTo).not.toHaveBeenCalled();
    expect(entry).toEqual({ status: 'ready', account: account(), challenge, facts: { methods: ['password', 'totp'], passkeyOnThisDevice: false, passkeysOffered: true } });
  });

  it('reads with the tab’s own client when the tab is already that account', async () => {
    const { context, session, request, search } = setup({ handle: 'handle-0-amara' });
    expect(await readChallenge(context, search)).toMatchObject({ status: 'ready' });
    expect(session.clientFor).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalled();
  });

  it('is signed out when the account isn’t signed in here, and reads nothing', async () => {
    const { context, read, search } = setup({ accounts: [account({ signedIn: false })] });
    expect(await readChallenge(context, search)).toMatchObject({ status: 'signed-out' });
    expect(read).not.toHaveBeenCalled();
    expect((await readChallenge(setup({ switches: false }).context, search)).status).toBe('signed-out');
  });

  it('is expired for a spent or made-up challenge or a link missing its parts, and switches nothing', async () => {
    const { context, session, search } = setup({ read: vi.fn().mockRejectedValue(new ApiError({ status: 400, code: 'CONFIRM_CHALLENGE_INVALID', message: 'x' })) });
    expect(await readChallenge(context, search)).toEqual({ status: 'expired' });
    expect(await readChallenge(context, { account: 'handle-0-amara' })).toEqual({ status: 'expired' });
    expect(session.switchTo).not.toHaveBeenCalled();
  });

  it('is unavailable when the challenge could not be read', async () => {
    const { context, search } = setup({ read: vi.fn().mockRejectedValue(new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x' })) });
    expect(await readChallenge(context, search)).toEqual({ status: 'unavailable' });
  });
});

describe('enterAccount', () => {
  it('switches the tab to the challenge’s account, unless it already is that account', async () => {
    const { session } = setup();
    await expect(enterAccount(session, 'handle-0-amara', account())).resolves.toBe(true);
    expect(session.switchTo).toHaveBeenCalledWith(0, 'handle-0-amara');

    const already = setup({ handle: 'handle-0-amara' });
    await expect(enterAccount(already.session, 'handle-0-amara', account())).resolves.toBe(true);
    expect(already.session.switchTo).not.toHaveBeenCalled();
  });

  it('is refused for an account that isn’t signed in here', async () => {
    const { session } = setup();
    await expect(enterAccount(session, 'handle-0-amara', account({ signedIn: false }))).resolves.toBe(false);
    await expect(enterAccount(setup({ switches: false }).session, 'handle-0-amara', account())).resolves.toBe(false);
  });
});
