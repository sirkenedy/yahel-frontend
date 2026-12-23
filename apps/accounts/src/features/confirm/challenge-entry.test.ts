import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@yahel/api-client';
import type { ClientAccount } from '@yahel/api-client';
import type { Session } from '@yahel/auth';
import { describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { enterChallenge } from './challenge-entry';

const account = (overrides: Partial<ClientAccount> = {}): ClientAccount => ({ handle: 'handle-0-amara', slot: 0, displayName: 'Amara Okafor', initials: 'AO', avatarUrl: null, email: 'amara@northwind.example', kind: 'personal', organisation: null, role: null, signedIn: true, ...overrides });
const challenge = { email: 'a***@northwind.example', methods: ['password', 'totp'], smsTo: null, passkeyOnThisDevice: false };
const noPasskeys = { credentials: undefined, supported: false };
let ids = 0;

const setup = ({ accounts = [account()], handle = null as string | null, switches = true, read = vi.fn().mockResolvedValue(challenge) } = {}) => {
  const store = createStore(() => ({ status: handle ? 'signed-in' : 'signed-out', profile: null, slot: handle ? 0 : null, handle }));
  const request = vi.fn((_method: string, path: string) => (path.endsWith('{id}') ? read() : Promise.resolve(null)));
  const session = { store, api: { request, requestList: vi.fn() }, switchTo: vi.fn().mockResolvedValue(switches) } as unknown as Session & { switchTo: ReturnType<typeof vi.fn> };
  const context = { session, queryClient: new QueryClient(), capabilities: { directory: { list: vi.fn().mockResolvedValue(accounts), remove: vi.fn() } }, passkeys: { isSupported: () => true } };
  return { context, session, read, search: { c: `challenge-${++ids}xx`, account: 'handle-0-amara' } };
};

describe('enterChallenge', () => {
  it('switches the tab to the account the link names, then reads the challenge', async () => {
    const { context, session, search } = setup();
    const entry = await enterChallenge(context, search, noPasskeys);
    expect(session.switchTo).toHaveBeenCalledWith(0, 'handle-0-amara');
    expect(entry).toMatchObject({ status: 'ready', facts: { methods: ['password', 'totp'], passkeyOnThisDevice: false, passkeysOffered: true } });
  });

  it('doesn’t switch when the tab is already that account', async () => {
    const { context, session, search } = setup({ handle: 'handle-0-amara' });
    await enterChallenge(context, search, noPasskeys);
    expect(session.switchTo).not.toHaveBeenCalled();
  });

  it('is signed out when the account isn’t signed in here, and reads nothing', async () => {
    const { context, read, search } = setup({ accounts: [account({ signedIn: false })] });
    expect(await enterChallenge(context, search, noPasskeys)).toMatchObject({ status: 'signed-out' });
    expect(read).not.toHaveBeenCalled();
  });

  it('is expired for a spent challenge or a link missing its parts', async () => {
    const { context, search } = setup({ read: vi.fn().mockRejectedValue(new ApiError({ status: 400, code: 'CONFIRM_CHALLENGE_INVALID', message: 'x' })) });
    expect(await enterChallenge(context, search, noPasskeys)).toEqual({ status: 'expired' });
    expect(await enterChallenge(context, { account: 'handle-0-amara' }, noPasskeys)).toEqual({ status: 'expired' });
  });

  it('is unavailable when the challenge could not be read', async () => {
    const { context, search } = setup({ read: vi.fn().mockRejectedValue(new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x' })) });
    expect(await enterChallenge(context, search, noPasskeys)).toEqual({ status: 'unavailable' });
  });
});
