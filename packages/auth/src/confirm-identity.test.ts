// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { ApiError } from '@yahel/api-client';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmCancelled, confirmAndRetry, useConfirmGate } from './confirm-identity';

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
