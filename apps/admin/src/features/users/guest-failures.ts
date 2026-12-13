import { DOMAIN_NOT_VERIFIED, TOO_MANY_REQUESTS, isApiError, isGuestLimitReached } from '@yahel/api-client';
import { guestsMessages } from './messages';

const m = guestsMessages.failed_;

/** Why an invitation was refused as a whole, in words, with what to do next. */
export function inviteFailureOf(error: unknown) {
  if (!isApiError(error)) return m.server;
  if (error.status === 0) return m.offline;
  if (error.isSubscriptionRequired) return m.subscription;
  if (isGuestLimitReached(error)) return m.limit(typeof error.details.limit === 'number' ? error.details.limit : null, typeof error.details.used === 'number' ? error.details.used : null);
  switch (error.code) {
    case DOMAIN_NOT_VERIFIED:
      return m.noDomain;
    case TOO_MANY_REQUESTS:
      return m.tooMany;
    case 'MFA_REQUIRED':
      return m.secondStep;
    case 'FORBIDDEN':
      return m.forbidden;
    case 'VALIDATION_ERROR':
      return m.invalid;
    default:
      return m.server;
  }
}

/** Why the download failed, in words. */
export const downloadFailureOf = (error: unknown) => (isApiError(error) && error.isSubscriptionRequired ? m.subscription : m.download);
