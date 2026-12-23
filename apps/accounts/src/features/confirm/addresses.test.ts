import { describe, expect, it } from 'vitest';
import { hostOf, shellAddressOf } from './addresses';

const home = 'https://myaccount.yahel.example/u/0/';

describe('shellAddressOf', () => {
  it('joins a Yahel Account path to the shell’s own origin', () => {
    expect(shellAddressOf('/u/0/security/password', home)).toBe('https://myaccount.yahel.example/u/0/security/password');
    expect(shellAddressOf('/u/3/security/two-step?step=codes', home)).toBe('https://myaccount.yahel.example/u/3/security/two-step?step=codes');
  });

  it('refuses anything that isn’t such a path', () => {
    for (const path of [null, '', 'https://evil.example/u/0/', '//evil.example/u/0/', '/u/0/../admin', '/u/0/./x', '/u//x', '/u/10/x', '/signin', '/u/0/x#y', '/u/0/a\\b', '/u/0/ x', 'javascript:alert(1)']) {
      expect(shellAddressOf(path, home)).toBeNull();
    }
  });

  it('names the host a person is going back to', () => {
    expect(hostOf(home)).toBe('myaccount.yahel.example');
  });
});
