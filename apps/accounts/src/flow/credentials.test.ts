import { describe, expect, it } from 'vitest';
import { isEmailShaped, newPasswordProblem, passwordStrength } from './credentials';
import type { NewPasswordWords } from './credentials';

const words: NewPasswordWords = {
  newPasswordRequired: 'Create a password.',
  newPasswordTooShort: 'Use 8 or more characters.',
  newPasswordTooLong: 'Use 128 characters or fewer.',
};

describe('isEmailShaped', () => {
  it.each(['amara@northwind.example', ' amara.okafor@yahel.example '])('accepts %s', (value) => expect(isEmailShaped(value)).toBe(true));
  it.each(['', 'amara', 'amara@', 'amara@northwind', 'a b@northwind.example', '@northwind.example'])('refuses "%s"', (value) => expect(isEmailShaped(value)).toBe(false));
});

describe('newPasswordProblem', () => {
  it('asks only for 8 to 128 characters of any kind, spaces included', () => {
    expect(newPasswordProblem('sunny mango river 42', words)).toBeNull();
    expect(newPasswordProblem('abcdefgh', words)).toBeNull();
    expect(newPasswordProblem('abcdefg', words)).toBe('Use 8 or more characters.');
    expect(newPasswordProblem('a'.repeat(128), words)).toBeNull();
    expect(newPasswordProblem('a'.repeat(129), words)).toBe('Use 128 characters or fewer.');
  });

  it('asks for a password when there is none', () => {
    expect(newPasswordProblem('', words)).toBe('Create a password.');
  });
});

describe('passwordStrength', () => {
  it('scores nothing for nothing, and at least one for anything', () => {
    expect(passwordStrength('')).toBe(0);
    expect(passwordStrength('a')).toBe(1);
  });

  it('rewards length, and marks down a password that contains the person’s name', () => {
    expect(passwordStrength('sunny mango river 42')).toBe(4);
    expect(passwordStrength('Sunrise-Lek1')).toBe(3);
    expect(passwordStrength('Amara loves Lekki 94!', 'amara')).toBe(3);
  });

  it('scores anything under 8 characters as weak whatever it mixes, and one that only just passes as fair', () => {
    expect(passwordStrength('Sh0rt-1')).toBe(1);
    expect(passwordStrength('abcdefgh')).toBe(2);
  });
});
