/** An app's sign-in request id, as the authorize redirect gives it: only its shape is checked. */
const REQUEST_ID = /^[A-Za-z0-9_-]{20,100}$/;
/** Anything longer than this from the address is not shown. */
const MAX_SHOWN = 2048;

export interface AppAccessSearch {
  request?: string;
}

export const validateAppAccessSearch = (search: Record<string, unknown>): AppAccessSearch =>
  typeof search.request === 'string' && REQUEST_ID.test(search.request) ? { request: search.request } : {};

export interface InvalidRequestSearch {
  error?: string;
  client_id?: string;
  redirect_uri?: string;
}

const shown = (value: unknown) => (typeof value === 'string' && value.length > 0 && value.length <= MAX_SHOWN ? value : undefined);

/** What the authorize endpoint put in the address. It is the app's, untrusted: shown as text, never followed. */
export const validateInvalidRequestSearch = (search: Record<string, unknown>): InvalidRequestSearch => {
  const error = shown(search.error);
  const clientId = shown(search.client_id);
  const redirectUri = shown(search.redirect_uri);
  return { ...(error ? { error } : {}), ...(clientId ? { client_id: clientId } : {}), ...(redirectUri ? { redirect_uri: redirectUri } : {}) };
};
