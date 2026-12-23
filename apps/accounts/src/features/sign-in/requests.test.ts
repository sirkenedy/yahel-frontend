import type { PasskeyRegistrar } from '@yahel/auth';
import { describe, expect, it, vi } from 'vitest';
import { preloadPasskeyOfferCheck } from './requests';

const loaded = vi.hoisted(() => vi.fn());
vi.mock('@yahel/api-client/security', () => {
  loaded();
  return { createSecurityClient: vi.fn() };
});

const registrar = (supported: boolean) => ({ isSupported: () => supported }) as PasskeyRegistrar;

describe('preloadPasskeyOfferCheck', () => {
  it('fetches the offer check’s code only on a step that can lead to the offer, where a passkey can be made', async () => {
    preloadPasskeyOfferCheck('email', registrar(true));
    preloadPasskeyOfferCheck('password', registrar(false));
    preloadPasskeyOfferCheck('password', null);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(loaded).not.toHaveBeenCalled();

    preloadPasskeyOfferCheck('password', registrar(true));
    await vi.waitFor(() => expect(loaded).toHaveBeenCalledTimes(1));
  });
});
