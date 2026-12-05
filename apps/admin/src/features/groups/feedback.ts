import { isApiError } from '@yahel/api-client';
import { groupsMessages as m } from './messages';

/** What went wrong, in plain words, for any refusal a Groups request can meet. Nothing the server wrote reaches the screen. */
export function failureOf(error: unknown): string {
  if (!isApiError(error)) return m.failed.server;
  if (error.status === 0) return m.failed.offline;
  switch (error.code) {
    case 'GROUP_SECURITY_BLOCKED':
      return m.failed.securityBlocked;
    case 'GROUP_NESTING_CYCLE':
      return m.failed.nestingCycle;
    case 'GROUP_LAST_OWNER':
      return m.failed.lastOwner;
    case 'ADDRESS_UNAVAILABLE':
      return m.failed.addressTaken;
    case 'DUPLICATE_RECORD':
      return m.failed.groupTaken;
    case 'DOMAIN_NOT_VERIFIED':
      return m.failed.domainNotVerified;
    case 'FORBIDDEN':
      return m.failed.forbidden;
    case 'MFA_REQUIRED':
      return m.failed.secondStep;
    case 'RESOURCE_NOT_FOUND':
    case 'NOT_FOUND':
      return m.failed.gone;
    case 'VALIDATION_ERROR':
      return m.failed.invalid;
    case 'TOO_MANY_REQUESTS':
      return m.failed.tooMany;
    default:
      return m.failed.server;
  }
}

/** The group is gone, or was never this organisation's. */
export const isGone = (error: unknown) => isApiError(error) && (error.status === 404 || error.code === 'RESOURCE_NOT_FOUND');
