/** What the shell sends with "Confirm it's you" (`accountsAppAddresses().confirm`). Only shapes are checked here; anything else is ignored. */
export interface ConfirmSearch {
  /** The challenge Yahel Account started. */
  c?: string;
  /** Which of this browser's accounts it is for, by its handle. */
  account?: string;
  /** The change it is for, a word from `CONFIRM_CHANGES`, which the screens put in words. */
  do?: string;
  /** The step on screen: each has its own address, so Back, Forward and a reload work. */
  step?: string;
}

const shapes = { c: /^[\w-]{8,128}$/, account: /^[\w-]{8,64}$/, do: /^[a-z-]{1,40}$/, step: /^[a-z-]{1,20}$/ };

export const validateConfirmSearch = (search: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(shapes).filter(([name, shape]) => typeof search[name] === 'string' && shape.test(search[name] as string)).map(([name]) => [name, search[name]])) as ConfirmSearch;
