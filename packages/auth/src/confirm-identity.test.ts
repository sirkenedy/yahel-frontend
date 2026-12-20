// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { ApiError } from '@yahel/api-client';
import type { ApiClient, PasskeyAssertionOptions } from '@yahel/api-client';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmCancelled, confirmAndRetry, createPasskeyConfirmer, useConfirmGate, useConfirmIdentity } from './confirm-identity';
import type { PasskeyEnvironment } from './passkeys';

describe('confirm and retry', () => {
  const confirmRequired = new ApiError({ status: 403, code: 'CONFIRM_REQUIRED', message: 'Confirm' });

  it('asks to confirm when any route answers CONFIRM_REQUIRED, then tries once more', async () => {
    const run = vi.fn().mockRejectedValueOnce(confirmRequired).mockResolvedValueOnce('done');
    const ask = vi.fn().mockResolvedValue(undefined);
    await expect(confirmAndRetry(run, ask)).resolves.toBe('done');
    expect(ask).toHaveBeenCalledOnce();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('tries once more only: a second CONFIRM_REQUIRED is the answer', async () => {
    const run = vi.fn().mockRejectedValue(confirmRequired);
    const ask = vi.fn().mockResolvedValue(undefined);
    await expect(confirmAndRetry(run, ask)).rejects.toBe(confirmRequired);
    expect(ask).toHaveBeenCalledOnce();
  });

  it('does not ask for any other failure, and stops when the person closes the dialog', async () => {
    const other = new ApiError({ status: 503, code: 'SERVICE_UNAVAILABLE', message: 'down' });
    const ask = vi.fn();
    await expect(confirmAndRetry(vi.fn().mockRejectedValue(other), ask)).rejects.toBe(other);
    expect(ask).not.toHaveBeenCalled();

    const run = vi.fn().mockRejectedValueOnce(confirmRequired);
    await expect(confirmAndRetry(run, () => Promise.reject(new ConfirmCancelled()))).rejects.toBeInstanceOf(ConfirmCancelled);
    expect(run).toHaveBeenCalledOnce();
  });
});

describe('useConfirmGate', () => {
  const confirmRequired = new ApiError({ status: 403, code: 'CONFIRM_REQUIRED', message: 'Confirm' });

  it('opens on CONFIRM_REQUIRED, retries once the person confirms, and ends with ConfirmCancelled when they close it', async () => {
    const { result } = renderHook(() => useConfirmGate());
    const run = vi.fn().mockRejectedValueOnce(confirmRequired).mockResolvedValueOnce('saved');
    let done: Promise<unknown> = Promise.resolve();
    await act(async () => {
      done = result.current.withConfirm(run);
    });
    expect(result.current.isOpen).toBe(true);
    act(() => result.current.confirmed());
    await expect(done).resolves.toBe('saved');
    expect(result.current.isOpen).toBe(false);

    const again = vi.fn().mockRejectedValue(confirmRequired);
    await act(async () => {
      done = result.current.withConfirm(again);
    });
    act(() => result.current.cancel());
    await expect(done).rejects.toBeInstanceOf(ConfirmCancelled);
    expect(again).toHaveBeenCalledOnce();
  });
});

describe('useConfirmGate with more than one request', () => {
  const confirmRequired = new ApiError({ status: 403, code: 'CONFIRM_REQUIRED', message: 'Confirm' });

  it('holds every request that needs a confirm, and one confirm retries them all', async () => {
    const { result } = renderHook(() => useConfirmGate());
    const first = vi.fn().mockRejectedValueOnce(confirmRequired).mockResolvedValueOnce('first');
    const second = vi.fn().mockRejectedValueOnce(confirmRequired).mockResolvedValueOnce('second');
    let firstDone: Promise<unknown> = Promise.resolve();
    let secondDone: Promise<unknown> = Promise.resolve();
    await act(async () => {
      firstDone = result.current.withConfirm(first);
      secondDone = result.current.withConfirm(second);
    });
    act(() => result.current.confirmed());
    await expect(firstDone).resolves.toBe('first');
    await expect(secondDone).resolves.toBe('second');
  });

  it('closing it ends each held request, and so does the gate going away (a page left, another account)', async () => {
    const { result, unmount } = renderHook(() => useConfirmGate());
    const held = [vi.fn().mockRejectedValue(confirmRequired), vi.fn().mockRejectedValue(confirmRequired)];
    let done: Promise<unknown>[] = [];
    await act(async () => {
      done = held.map((run) => result.current.withConfirm(run));
    });
    act(() => result.current.cancel());
    for (const one of done) await expect(one).rejects.toBeInstanceOf(ConfirmCancelled);

    const left = vi.fn().mockRejectedValue(confirmRequired);
    let leftDone: Promise<unknown> = Promise.resolve();
    await act(async () => {
      leftDone = result.current.withConfirm(left);
    });
    unmount();
    await expect(leftDone).rejects.toBeInstanceOf(ConfirmCancelled);
    expect(left).toHaveBeenCalledOnce();
  });
});

const challenge = (token: string): PasskeyAssertionOptions => ({ challenge: 'Y29uZmlybQ', challengeToken: token, rpId: 'localhost', timeoutMs: 60_000, userVerification: 'required', allowCredentials: [] });
const bytes = (...values: number[]) => new Uint8Array(values).buffer;
const credential = { rawId: bytes(1, 2, 3), response: { clientDataJSON: bytes(4), authenticatorData: bytes(5), signature: bytes(6), userHandle: null } };

describe('confirming with a passkey', () => {
  it('fetches the challenge ahead, so the press opens the prompt with no request in between, then finishes', async () => {
    const order: string[] = [];
    const confirmation = {
      begin: vi.fn(async () => (order.push('begin'), challenge('ahead'))),
      finish: vi.fn(async (token: string) => (order.push(`finish ${token}`), { confirmedUntil: '' })),
    };
    const get = vi.fn(async () => (order.push('prompt'), credential));
    const confirmer = createPasskeyConfirmer(confirmation, { credentials: { get } as unknown as PasskeyEnvironment['credentials'], supported: true });
    confirmer.prepare();
    await Promise.resolve();
    await expect(confirmer.confirm()).resolves.toBe(true);
    expect(order).toEqual(['begin', 'prompt', 'finish ahead']);
  });

  it('a closed prompt confirms nothing, and the next press has a fresh challenge ready', async () => {
    const confirmation = { begin: vi.fn(async () => challenge('next')), finish: vi.fn() };
    const get = vi.fn().mockRejectedValueOnce(new DOMException('closed', 'NotAllowedError'));
    const confirmer = createPasskeyConfirmer(confirmation, { credentials: { get } as unknown as PasskeyEnvironment['credentials'], supported: true });
    confirmer.prepare();
    await expect(confirmer.confirm()).resolves.toBe(false);
    expect(confirmation.finish).not.toHaveBeenCalled();
    expect(confirmation.begin).toHaveBeenCalledTimes(2);
  });
});

describe('useConfirmIdentity', () => {
  const setUp = (answer: () => Promise<unknown>, options: { withPasskey?: boolean; onNoPassword?: () => void; get?: () => Promise<unknown> } = {}) => {
    const queryClient = new QueryClient();
    const password = vi.fn(answer);
    const passkeyBegin = vi.fn(async () => ({ options: { challenge: 'Y29uZmlybQ', rpId: 'localhost', timeout: 60_000, userVerification: 'required' }, challengeToken: 'ahead' }));
    const passkeyFinish = vi.fn(async () => ({ confirmedUntil: '' }));
    const api = { me: { confirm: { password, passkeyBegin, passkeyFinish } } } as unknown as ApiClient;
    const onConfirmed = vi.fn();
    const environment = () => ({ credentials: { get: options.get ?? (async () => credential) } as unknown as PasskeyEnvironment['credentials'], supported: true });
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: queryClient }, children);
    const hook = renderHook(() => useConfirmIdentity(api, { withPasskey: options.withPasskey ?? false, active: true, onConfirmed, onNoPassword: options.onNoPassword, environment }), { wrapper });
    return { ...hook, queryClient, password, passkeyBegin, passkeyFinish, onConfirmed };
  };
  const type = (result: { current: ReturnType<typeof useConfirmIdentity> }, value: string) => act(() => result.current.setPassword(value));

  it('asks for the password when nothing is typed, without a request', () => {
    const { result, password } = setUp(async () => ({}));
    act(() => result.current.submit());
    expect(result.current.problem).toBe('empty');
    expect(password).not.toHaveBeenCalled();
  });

  it('sends one request per press, and keeps no copy of the password in the query client', async () => {
    const { result, password, queryClient, onConfirmed } = setUp(async () => ({ confirmedUntil: '' }));
    type(result, 'correct horse');
    act(() => {
      result.current.submit();
      result.current.submit();
    });
    expect(queryClient.getMutationCache().getAll().map((mutation) => mutation.state.variables)).toEqual([undefined]);
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledOnce());
    expect(password).toHaveBeenCalledOnce();
    expect(password).toHaveBeenCalledWith({ password: 'correct horse' });
    expect(result.current.password).toBe('');
    await waitFor(() => expect(queryClient.getMutationCache().getAll()).toEqual([]));
  });

  it('words what went wrong: the wrong password at the field, too many tries, anything else', async () => {
    const answers = [new ApiError({ status: 401, code: 'INVALID_CREDENTIALS', message: '' }), new ApiError({ status: 429, code: 'TOO_MANY_REQUESTS', message: '' }), new ApiError({ status: 503, code: 'SERVICE_UNAVAILABLE', message: '' })];
    const { result } = setUp(async () => Promise.reject(answers.shift()));
    type(result, 'guess');
    act(() => result.current.submit());
    await waitFor(() => expect(result.current.problem).toBe('wrong'));
    expect(result.current.failure).toBeNull();
    act(() => result.current.submit());
    await waitFor(() => expect(result.current.failure).toBe('too-many'));
    act(() => result.current.submit());
    await waitFor(() => expect(result.current.failure).toBe('failed'));
    type(result, 'guess again');
    expect(result.current.failure).toBeNull();
  });

  it('an account the server says has no password is handed to its passkey', async () => {
    const onNoPassword = vi.fn();
    const { result } = setUp(async () => Promise.reject(new ApiError({ status: 403, code: 'FORBIDDEN', message: '' })), { onNoPassword });
    type(result, 'anything');
    act(() => result.current.submit());
    await waitFor(() => expect(onNoPassword).toHaveBeenCalledOnce());
    expect(result.current.failure).toBeNull();
  });

  it('with a passkey: the challenge is fetched when the step opens; a closed prompt says nothing', async () => {
    const { result, passkeyBegin, passkeyFinish, onConfirmed } = setUp(async () => ({}), { withPasskey: true, get: async () => Promise.reject(new DOMException('closed', 'NotAllowedError')) });
    await waitFor(() => expect(passkeyBegin).toHaveBeenCalledOnce());
    act(() => result.current.submit());
    await waitFor(() => expect(passkeyBegin).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(result.current.failure).toBeNull();
    expect(passkeyFinish).not.toHaveBeenCalled();
    expect(onConfirmed).not.toHaveBeenCalled();
  });
});
