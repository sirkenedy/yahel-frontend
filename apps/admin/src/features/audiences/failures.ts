import { isApiError } from '@yahel/api-client';
import type { TargetAudienceApp } from '@yahel/api-client';
import { appWords, audiencesMessages } from './messages';

const m = audiencesMessages.errors;

const isApp = (value: unknown): value is TargetAudienceApp => typeof value === 'string' && value in appWords;

/** The apps a `TARGET_AUDIENCE_IN_USE` refusal names (`meta.apps`), or `null` when the error is another. */
export function appsInUse(error: unknown): TargetAudienceApp[] | null {
  if (!isApiError(error) || error.code !== 'TARGET_AUDIENCE_IN_USE') return null;
  const apps = error.details.apps;
  return Array.isArray(apps) ? apps.filter(isApp) : [];
}

/** Whether a name the server refused is one another audience already has. */
export const isNameTaken = (error: unknown) => isApiError(error) && error.code === 'DUPLICATE_RECORD';

/** What went wrong, in plain words, for any change to an audience or its members. */
export function failureOf(error: unknown, organisation: string) {
  if (!isApiError(error)) return m.server;
  if (error.status === 0) return m.offline;
  switch (error.code) {
    case 'FORBIDDEN':
      return m.forbidden;
    case 'MFA_REQUIRED':
      return m.secondStep;
    case 'RESOURCE_NOT_FOUND':
      return m.gone;
    case 'VALIDATION_ERROR':
      return m.invalid;
    case 'TARGET_AUDIENCE_PROTECTED':
      return m.protected;
    case 'TARGET_AUDIENCE_IN_USE':
      return m.inUse(appsInUse(error) ?? []);
    case 'TARGET_AUDIENCE_GUEST_NOT_ALLOWED': {
      const emails = error.details.emails;
      return m.guests(Array.isArray(emails) ? emails.filter((email): email is string => typeof email === 'string') : []);
    }
    case 'TARGET_AUDIENCE_AMBIGUOUS_EMAIL':
      return m.ambiguous;
    case 'TARGET_AUDIENCE_MEMBERS_NOT_FOUND':
      return m.unknown(organisation);
    case 'TARGET_AUDIENCE_MEMBER_NOT_IN_TENANT':
      return m.notActive(organisation);
    default:
      return m.server;
  }
}
