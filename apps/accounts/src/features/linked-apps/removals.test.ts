import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UNDO_WINDOW, holdRemoval, sendRemovalNow } from './removals';

const removal = () => ({ send: vi.fn(), restore: vi.fn() });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  sendRemovalNow();
  vi.useRealTimers();
});

describe('a removal waiting for Undo', () => {
  it('is sent once its time is up, and not before', () => {
    const waiting = removal();
    holdRemoval(waiting);

    vi.advanceTimersByTime(UNDO_WINDOW - 1);
    expect(waiting.send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(waiting.send).toHaveBeenCalledOnce();
    expect(waiting.send).toHaveBeenCalledWith(false);
    expect(waiting.restore).not.toHaveBeenCalled();
  });

  it('is never sent once taken back, and taking it back twice restores once', () => {
    const waiting = removal();
    const undo = holdRemoval(waiting);

    undo();
    undo();
    vi.advanceTimersByTime(UNDO_WINDOW * 2);
    expect(waiting.send).not.toHaveBeenCalled();
    expect(waiting.restore).toHaveBeenCalledOnce();
  });

  it('is sent at once, kept alive, when the page is hidden or left, and cannot be taken back after', () => {
    const hidden = removal();
    const undo = holdRemoval(hidden);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    vi.restoreAllMocks();
    expect(hidden.send).toHaveBeenCalledWith(true);
    undo();
    expect(hidden.restore).not.toHaveBeenCalled();

    const left = removal();
    holdRemoval(left);
    window.dispatchEvent(new Event('pagehide'));
    expect(left.send).toHaveBeenCalledWith(true);
    vi.advanceTimersByTime(UNDO_WINDOW);
    expect(left.send).toHaveBeenCalledOnce();
  });

  it('is sent straight away when another removal starts, so only one ever waits', () => {
    const first = removal();
    const second = removal();
    holdRemoval(first);
    holdRemoval(second);

    expect(first.send).toHaveBeenCalledWith(false);
    expect(second.send).not.toHaveBeenCalled();
    sendRemovalNow();
    expect(second.send).toHaveBeenCalledOnce();
  });

  it('stops listening to the page once settled', () => {
    const settled = removal();
    holdRemoval(settled);
    vi.advanceTimersByTime(UNDO_WINDOW);
    window.dispatchEvent(new Event('pagehide'));
    expect(settled.send).toHaveBeenCalledOnce();
  });
});
