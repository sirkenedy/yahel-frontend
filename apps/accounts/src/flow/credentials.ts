// The rules both flows apply to what a person types, as facts. Each flow puts them into its own words.

const emailShape = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// The rule for a new password, the design's and the backend's alike: 8 to 128 characters of any kind, spaces included.
export const MIN_NEW_PASSWORD = 8;
export const MAX_NEW_PASSWORD = 128;

export const isEmailShaped = (value: string) => emailShape.test(value.trim());

/** A flow's words for a new password the rule turns down. */
export interface NewPasswordWords {
  newPasswordRequired: string;
  newPasswordTooShort: string;
  newPasswordTooLong: string;
}

/** What stops a new password being accepted, or `null` when it can be used. */
export function newPasswordProblem(password: string, words: NewPasswordWords): string | null {
  if (password === '') return words.newPasswordRequired;
  if (password.length < MIN_NEW_PASSWORD) return words.newPasswordTooShort;
  return password.length > MAX_NEW_PASSWORD ? words.newPasswordTooLong : null;
}

/** The code the backend emails to confirm an address: six letters and numbers. */
export const EMAILED_CODE_LENGTH = 6;

export type StrengthScore = 0 | 1 | 2 | 3 | 4;

/** The design's meter: long enough, then longer still, then not containing the person's own name. Length is what makes a password hard to guess. */
export function passwordStrength(password: string, ownName = ''): StrengthScore {
  if (password === '') return 0;
  if (password.length < MIN_NEW_PASSWORD) return 1;
  if (password.length < 12) return 2;
  return password.length >= 14 && (ownName === '' || !password.toLowerCase().includes(ownName.toLowerCase())) ? 4 : 3;
}
