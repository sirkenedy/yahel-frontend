import { describe, expect, it } from 'vitest';
import { validateConfirmSearch } from './search';

describe('validateConfirmSearch', () => {
  it('keeps what has the right shape and drops the rest', () => {
    expect(validateConfirmSearch({ c: 'challenge-12345', account: 'handle-0-amara', do: 'password', step: 'text-code', return: 'x' })).toEqual({ c: 'challenge-12345', account: 'handle-0-amara', do: 'password', step: 'text-code' });
    expect(validateConfirmSearch({ c: 'short', account: 'has space in', do: 'Password!', step: 42 })).toEqual({});
  });
});
