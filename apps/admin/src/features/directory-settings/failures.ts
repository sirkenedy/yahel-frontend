import { isApiError } from '@yahel/api-client';
import { directorySettingsMessages } from './messages';

const m = directorySettingsMessages;

/** What went wrong, in plain words, for any refusal a Directory settings request can meet. Nothing the server wrote reaches the screen. */
export function failureOf(error: unknown): string {
  if (!isApiError(error)) return m.failed.server;
  if (error.status === 0) return m.failed.offline;
  switch (error.code) {
    case 'DIRECTORY_NAME_TAKEN':
      return m.form.nameTaken;
    case 'DIRECTORY_LIMIT_REACHED':
      return m.form.limit(typeof error.details.limit === 'number' ? error.details.limit : 100);
    case 'GROUP_NOT_SECURITY':
      return m.failed.notSecurity;
    case 'GROUP_SECURITY_BLOCKED':
      return m.failed.securityBlocked;
    case 'FORBIDDEN':
      return m.failed.forbidden;
    case 'MFA_REQUIRED':
      return m.failed.secondStep;
    case 'POLICY_ORDER_MISMATCH':
      return m.failed.orderChanged;
    case 'NOT_FOUND':
    case 'POLICY_GROUP_NOT_LISTED':
    case 'OU_NOT_FOUND':
    case 'GROUP_NOT_FOUND':
    case 'DIRECTORY_NOT_FOUND':
      return m.failed.gone;
    case 'TOO_MANY_REQUESTS':
      return m.failed.busy;
    case 'VALIDATION_ERROR':
      return m.failed.invalid;
    default:
      return m.failed.server;
  }
}
