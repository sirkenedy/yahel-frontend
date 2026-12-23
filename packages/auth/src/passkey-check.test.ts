import { ApiError } from '@yahel/api-client';
import type { PasskeyAssertionOptions } from '@yahel/api-client';
import { describe, expect, it, vi } from 'vitest';
import { createPasskeyChecker, isConfirmRequired, needsSecondStep } from './passkey-check';
import type { PasskeyEnvironment } from './passkeys';

const challenge = (token: string): PasskeyAssertionOptions => ({ challenge: 'Y29uZmlybQ', challengeToken: token, rpId: 'localhost', timeoutMs: 60_000, userVerification: 'required', allowCredentials: [] });
const bytes = (...values: number[]) => new Uint8Array(values).buffer;
const credential = { rawId: bytes(1, 2, 3), response: { clientDataJSON: bytes(4), authenticatorData: bytes(5), signature: bytes(6), userHandle: null } };
const environmentWith = (get: () => Promise<unknown>): PasskeyEnvironment => ({ credentials: { get } as unknown as PasskeyEnvironment['credentials'], supported: true });

describe('a passkey check', () => {
  it('fetches the challenge ahead, so the press opens the prompt with no request in between, then answers what finish does', async () => {
    const order: string[] = [];
    const passkeyCheck = {
      begin: vi.fn(async () => (order.push('begin'), challenge('ahead'))),
      finish: vi.fn(async (token: string) => (order.push(`finish ${token}`), { returnPath: '/u/0/security' })),
    };
    const checker = createPasskeyChecker(passkeyCheck, environmentWith(async () => (order.push('prompt'), credential)));
    checker.prepare();
    await Promise.resolve();
    await expect(checker.check()).resolves.toEqual({ returnPath: '/u/0/security' });
    expect(order).toEqual(['begin', 'prompt', 'finish ahead']);
  });

  it('a closed prompt passes nothing, and the next press has a fresh challenge ready', async () => {
    const passkeyCheck = { begin: vi.fn(async () => challenge('next')), finish: vi.fn() };
    const checker = createPasskeyChecker(passkeyCheck, environmentWith(() => Promise.reject(new DOMException('closed', 'NotAllowedError'))));
    checker.prepare();
    await expect(checker.check()).resolves.toBeNull();
    expect(passkeyCheck.finish).not.toHaveBeenCalled();
    expect(passkeyCheck.begin).toHaveBeenCalledTimes(2);
  });

  it('a refused answer is thrown, and a fresh challenge is fetched for the next press', async () => {
    const refused = new ApiError({ status: 401, code: 'PASSKEY_VERIFICATION_FAILED', message: 'no' });
    const passkeyCheck = { begin: vi.fn(async () => challenge('t')), finish: vi.fn().mockRejectedValue(refused) };
    const checker = createPasskeyChecker(passkeyCheck, environmentWith(async () => credential));
    await expect(checker.check()).rejects.toBe(refused);
    expect(passkeyCheck.begin).toHaveBeenCalledTimes(2);
  });
});

describe('a refusal for want of a confirm', () => {
  it('is CONFIRM_REQUIRED from any route, and asks for a second step only when the server says so', () => {
    const plain = new ApiError({ status: 403, code: 'CONFIRM_REQUIRED', message: 'Confirm' });
    const secondStep = new ApiError({ status: 403, code: 'CONFIRM_REQUIRED', message: 'Confirm', details: { needs: 'secondStep' } });
    expect([isConfirmRequired(plain), needsSecondStep(plain)]).toEqual([true, false]);
    expect([isConfirmRequired(secondStep), needsSecondStep(secondStep)]).toEqual([true, true]);
    expect(isConfirmRequired(new ApiError({ status: 403, code: 'FORBIDDEN', message: 'no' }))).toBe(false);
  });
});
