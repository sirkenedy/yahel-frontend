import { describe, expect, it, vi } from 'vitest';
import { followAppAddress } from './redirect';

describe('followAppAddress', () => {
  it('follows a web address', () => {
    const go = vi.fn();
    followAppAddress('https://kanbancloud.example/auth/back?code=c', go);
    expect(go).toHaveBeenCalledWith('https://kanbancloud.example/auth/back?code=c');
  });

  it('refuses any other scheme', () => {
    const go = vi.fn();
    expect(() => followAppAddress('javascript:alert(1)', go)).toThrow();
    expect(go).not.toHaveBeenCalled();
  });
});
