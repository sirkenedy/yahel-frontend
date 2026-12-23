// A path in Yahel Account and nothing else: `/u/<slot>/`, plain segments, an optional plain query. No `.` or `..`
// segment, no empty one, no backslash, no fragment and no scheme, so it can only ever name a page of the shell.
const SHELL_PATH = /^\/u\/\d\/(?:[\w-]+\/?)*(?:\?[\w=&%-]*)?$/;

/**
 * The address in Yahel Account that an answered challenge goes back to: its `returnPath` on the shell's own origin
 * (rulebook 4.5). `null` for anything that is not such a path, so the caller falls back to the account's home.
 */
export function shellAddressOf(returnPath: string | null, accountHome: string): string | null {
  if (!returnPath || !SHELL_PATH.test(returnPath)) return null;
  const origin = new URL(accountHome).origin;
  const address = new URL(returnPath, origin);
  return address.origin === origin ? address.href : null;
}

/** The host a person is going back to, as "Returning to myaccount.yahel.com" names it. */
export const hostOf = (address: string) => new URL(address).host;
