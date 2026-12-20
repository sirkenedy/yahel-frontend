import { describe, expect, it } from 'vitest';
import { signInMessages as m } from './messages';
import { emailProblem, newPasswordProblem, passwordStrength } from './validation';

describe('emailProblem', () => {
  it('accepts an address, ignoring space around it', () => {
    expect(emailProblem(' amara@northwind.example ')).toBeNull();
  });

  it.each([
    ['', m.emailRequired],
    ['   ', m.emailRequired],
    ['amara', m.emailInvalid],
    ['amara@northwind', m.emailInvalid],
    ['amara @northwind.example', m.emailInvalid],
  ])('explains what is wrong with %j', (value, problem) => {
    expect(emailProblem(value)).toBe(problem);
  });
});

describe('newPasswordProblem', () => {
  it('asks only for 8 to 128 characters, of any kind', () => {
    expect(newPasswordProblem('Sh-1abc')).toBe('Use 8 or more characters.');
    expect(newPasswordProblem('a'.repeat(129))).toBe('Use 128 characters or fewer.');
    expect(newPasswordProblem('sunny mango river 42')).toBeNull();
    expect(newPasswordProblem('lowercase')).toBeNull();
  });

  it('asks for a password when there is none', () => {
    expect(newPasswordProblem('')).toBe(m.newPasswordRequired);
  });

  it('builds its words from the messages', () => {
    expect(newPasswordProblem('SHORT')).toBe(m.newPasswordTooShort);
    expect(newPasswordProblem('x'.repeat(200))).toBe(m.newPasswordTooLong);
  });
});

describe('passwordStrength', () => {
  it.each([
    ['', 0],
    ['abc', 1],
    ['Abc1!-x', 1],
    ['abcdefgh', 2],
    ['Abcdef1!', 2],
    ['Abcdefghij1!', 3],
    ['Abcdefghijkl1!', 4],
  ])('scores %j as %i', (password, score) => {
    expect(passwordStrength(password)).toBe(score);
  });

  it('marks down a password that contains the person’s own name', () => {
    expect(passwordStrength('Amara-sunrise-94', 'Amara')).toBe(3);
    expect(passwordStrength('Lekki-sunrise-94', 'Amara')).toBe(4);
  });
});
