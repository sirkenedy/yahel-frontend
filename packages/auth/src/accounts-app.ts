/** A handle names an account in this browser only; the accounts app looks it up. It is opaque, so only its shape is checked. */
const HANDLE = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * The changes Yahel Account asks "Confirm it's you" before, by the word it sends the accounts app (`do`), which tells
 * the person what they are about to do. The same word comes back as what to finish (`resume`).
 */
export const CONFIRM_CHANGES = [
  'password',
  'two-step-on',
  'two-step-off',
  'authenticator',
  'authenticator-remove',
  'backup-codes',
  'backup-codes-remove',
  'passkey-add',
  'passkey-remove',
  'phone-add',
  'phone-remove',
  'phone-first',
  'recovery-phone',
  'recovery-phone-remove',
  'recovery-email',
  'device-sign-out',
  'session-sign-out',
  'sign-out-others',
  'secure-account',
] as const;
export type ConfirmChange = (typeof CONFIRM_CHANGES)[number];
export const isConfirmChange = (value: unknown): value is ConfirmChange => CONFIRM_CHANGES.includes(value as ConfirmChange);

export interface AccountsAppAddresses {
  /** The accounts app, with a trailing slash. */
  accountsUrl: string;
  /** Where the accounts app sends the person once signed in: this app's home, which it gives the account's slot. */
  home: string;
  /**
   * Which app is asking, when the accounts app must check who may enter: `admin` asks it for an
   * administrator account, with a notice saying so.
   */
  purpose?: 'admin';
}

/**
 * The addresses in the accounts app an app sends people to. Never an email address: only the account's
 * opaque handle, which means nothing outside this browser (rulebook 4.1).
 */
export function accountsAppAddresses({ accountsUrl, home, purpose }: AccountsAppAddresses) {
  const at = (path: string, search: Record<string, string> = {}) => {
    const url = new URL(path, accountsUrl);
    for (const [name, value] of Object.entries({ ...search, return: home, ...(purpose ? { for: purpose } : {}) })) url.searchParams.set(name, value);
    return url.href;
  };
  return {
    /** Sign-in; its chooser decides between the list and the email step. */
    signIn: () => at('signin'),
    /** The email step, empty: adding an account beside the others. */
    addAccount: () => at('signin/email'),
    /** The password step for a signed-out account of this browser, or the chooser if the handle is not one. */
    signInTo: (handle: string) => (HANDLE.test(handle) ? at('signin', { account: handle }) : at('signin')),
    /**
     * "Confirm it's you" for a challenge the app started (`c`), as the account `handle` names, before `change` (what the
     * person is about to do, a word the accounts app knows, such as `password`). The accounts app goes back to the path
     * the challenge holds once it is answered, and to `return` (this app's home) on Cancel.
     */
    confirm: (challengeId: string, handle: string, change: ConfirmChange) => at('challenge', { c: challengeId, account: handle, do: change }),
  };
}

export type AccountsApp = ReturnType<typeof accountsAppAddresses>;
