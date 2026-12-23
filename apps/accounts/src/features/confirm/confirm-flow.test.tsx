import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '@yahel/api-client';
import { act, render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ConfirmSession } from './challenge-entry';
import { ConfirmFlowProvider, useConfirmFlow } from './confirm-flow';
import type { ConfirmFlowValue } from './confirm-flow';
import type { ConfirmStep } from './machine';
import { createConfirmStore } from './store';

const home = 'https://myaccount.yahel.example/u/0/';

const setup = (step: ConfirmStep = 'password') => {
  const store = createConfirmStore();
  const confirm = { password: vi.fn(), totp: vi.fn(), sms: vi.fn(), smsSend: vi.fn(), backupCode: vi.fn() };
  const checker = { prepare: vi.fn(), check: vi.fn() };
  const flow = { id: 'challenge-1', handle: 'handle-0-amara', store, security: { confirm }, checker } as unknown as ConfirmSession;
  const navigate = vi.fn();
  const go = vi.fn();
  let latest: ConfirmFlowValue | undefined;
  const Probe = () => {
    latest = useConfirmFlow();
    return null;
  };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <ConfirmFlowProvider step={step} flow={flow} facts={{ methods: ['passkey', 'password', 'sms'], passkeyOnThisDevice: false, passkeysOffered: true }} challenge={{ email: 'a***@x.example', smsTo: '***0142' }} account={null} profile={null} change="password" navigate={navigate} accountHome={home} cancelTo={home} go={go} helpHref={null} forgotPassword={null} screens={{ exits: { signIn: '/signin' } }}>
        <Probe />
      </ConfirmFlowProvider>
    </QueryClientProvider>,
  );
  return { store, confirm, checker, navigate, go, flow: () => latest! };
};

describe('ConfirmFlowProvider', () => {
  it('answers with the password, keeps where Yahel Account continues, and goes there', async () => {
    const { store, confirm, navigate, go, flow } = setup();
    confirm.password.mockResolvedValue({ returnPath: '/u/0/security/password' });

    act(() => flow().actions.checkPassword('secret'));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('verified', { replace: true }));
    expect(confirm.password).toHaveBeenCalledWith('challenge-1', 'secret');
    expect(store.getState().returnPath).toBe('/u/0/security/password');
    expect(flow().state.returnTo).toEqual({ address: 'https://myaccount.yahel.example/u/0/security/password', host: 'myaccount.yahel.example' });
    act(() => flow().actions.returnNow());
    expect(go).toHaveBeenCalledWith('https://myaccount.yahel.example/u/0/security/password');
  });

  it('keeps Back to Yahel Account the same across renders, so the automatic return isn’t put off', async () => {
    const { confirm, flow } = setup();
    confirm.password.mockResolvedValue({ returnPath: '/u/0/security/password' });
    act(() => flow().actions.checkPassword('secret'));
    await waitFor(() => expect(flow().state.returnTo.address).toContain('/security/password'));

    const returnNow = flow().actions.returnNow;
    act(() => flow().actions.checkPassword('again'));
    await waitFor(() => expect(confirm.password).toHaveBeenCalledTimes(2));
    expect(flow().actions.returnNow).toBe(returnNow);
  });

  it('goes back to Yahel Account’s home when the path it is given isn’t one of its own', async () => {
    const { confirm, flow } = setup();
    confirm.password.mockResolvedValue({ returnPath: 'https://evil.example/' });
    act(() => flow().actions.checkPassword('secret'));
    await waitFor(() => expect(flow().state.returnTo.address).toBe(home));
  });

  it('ends the flow when the challenge is spent, and keeps a wrong answer at the field', async () => {
    const { store, confirm, flow } = setup();
    confirm.password.mockRejectedValueOnce(new ApiError({ status: 401, code: 'INVALID_CREDENTIALS', message: 'x' }));
    act(() => flow().actions.checkPassword('wrong'));
    await waitFor(() => expect(flow().meta.requests.password.feedback).toMatchObject({ place: 'field', field: 'password' }));
    expect(store.getState().expired).toBe(false);

    confirm.password.mockRejectedValueOnce(new ApiError({ status: 400, code: 'CONFIRM_CHALLENGE_INVALID', message: 'x' }));
    act(() => flow().actions.checkPassword('again'));
    await waitFor(() => expect(store.getState().expired).toBe(true));
  });

  it('treats a closed passkey prompt as no answer', async () => {
    const { checker, navigate, flow } = setup('passkey');
    checker.check.mockResolvedValue(null);
    act(() => flow().actions.startPasskey());
    await waitFor(() => expect(flow().state.passkeyCancelled).toBe(true));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('texts a code only when asked, and keeps only the masked number', async () => {
    const { confirm, flow } = setup('text-code');
    confirm.smsSend.mockResolvedValue({ message: 'Code sent.', sentTo: '***0142', resendInSeconds: 30, sendsLeft: 4 });
    expect(confirm.smsSend).not.toHaveBeenCalled();
    act(() => flow().actions.sendTextCode());
    await waitFor(() => expect(flow().state.textedTo).toBe('***0142'));
  });
});
