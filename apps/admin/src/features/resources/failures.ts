import { isApiError } from '@yahel/api-client';
import { resourcesMessages } from './messages';

const m = resourcesMessages.failed;

/** The floors a `FLOOR_IN_USE` refusal names (`meta.floors`), with how many resources are on each. */
function floorsInUse(details: Record<string, unknown>) {
  const floors = Array.isArray(details.floors) ? (details.floors as unknown[]) : [];
  return floors.flatMap((one) => {
    const floor = one as { name?: unknown; resourceCount?: unknown };
    return typeof floor.name === 'string' && floor.name ? [{ name: floor.name, resourceCount: typeof floor.resourceCount === 'number' ? floor.resourceCount : 0 }] : [];
  });
}

/** What went wrong, in plain words, for any refusal a Buildings and resources request can meet. Nothing the server wrote reaches the screen. */
export function failureOf(error: unknown): string {
  if (!isApiError(error)) return m.server;
  if (error.status === 0) return m.offline;
  switch (error.code) {
    case 'BUILDING_NAME_TAKEN':
      return m.buildingNameTaken;
    case 'BUILDING_CODE_TAKEN':
      return m.buildingCodeTaken;
    case 'BUILDING_NOT_EMPTY':
      return m.buildingNotEmpty;
    case 'FLOOR_IN_USE': {
      const floors = floorsInUse(error.details);
      return floors.length ? m.floorsInUse(floors) : m.floorInUse;
    }
    case 'FLOOR_NOT_FOUND':
      return m.floorNotFound;
    case 'BUILDING_LOCATION_INVALID':
      return m.location;
    case 'RESOURCE_NAME_TAKEN':
    case 'DUPLICATE_RECORD':
      return m.resourceNameTaken;
    case 'RESOURCE_CAPACITY_REQUIRED':
      return m.capacityRequired;
    case 'RESOURCE_LOCATION_REQUIRED':
      return m.locationRequired;
    case 'ADDRESS_UNAVAILABLE':
      return m.addressUnavailable;
    case 'RESOURCE_FEATURE_NAME_TAKEN':
      return m.featureNameTaken;
    case 'FORBIDDEN':
      return m.forbidden;
    case 'MFA_REQUIRED':
      return m.secondStep;
    case 'RESOURCE_NOT_FOUND':
    case 'NOT_FOUND':
      return m.gone;
    case 'VALIDATION_ERROR':
      if (isLongerThanOrganisation(error)) return m.shorterLimit;
      if (Array.isArray(error.details.unknownGroups)) return m.groupGone;
      return m.invalid;
    case 'TOO_MANY_REQUESTS':
      return m.tooMany;
    default:
      return m.server;
  }
}

export const codeOf = (error: unknown) => (isApiError(error) ? error.code : null);

/** The thing asked for is gone, or was never this organisation's. */
export const isGone = (error: unknown) => isApiError(error) && (error.status === 404 || error.code === 'RESOURCE_NOT_FOUND' || error.code === 'NOT_FOUND');

/** A resource's longest booking was refused for being longer than the organisation's (`meta.organisationMaxDuration`). */
export const isLongerThanOrganisation = (error: unknown) => isApiError(error) && error.code === 'VALIDATION_ERROR' && typeof error.details.organisationMaxDuration === 'string';

export type RefusedReason = 'not_email' | 'not_domain' | 'own_domain';

/** The outside people and domains the server refused (`meta.invalidEntries`), each with why; empty for any other error. */
export function refusedEntries(error: unknown): { value: string; reason: RefusedReason }[] {
  if (!isApiError(error) || error.code !== 'VALIDATION_ERROR' || !Array.isArray(error.details.invalidEntries)) return [];
  return (error.details.invalidEntries as unknown[]).flatMap((one) => {
    const entry = one as { value?: unknown; reason?: unknown };
    const reason = entry.reason === 'not_email' || entry.reason === 'not_domain' || entry.reason === 'own_domain' ? entry.reason : null;
    return typeof entry.value === 'string' && reason ? [{ value: entry.value.toLowerCase(), reason }] : [];
  });
}

export interface BookersRefusal {
  entries: { value: string; reason: RefusedReason }[];
  /** Group ids. */
  groups: string[];
}

/** What a refused save of who can book names: the outside entries (`meta.invalidEntries`) and the groups (`meta.unknownGroups`) to take out, or `null` when it names nothing. */
export function bookersRefusalOf(error: unknown): BookersRefusal | null {
  if (!isApiError(error) || error.code !== 'VALIDATION_ERROR') return null;
  const unknown = error.details.unknownGroups;
  const groups = Array.isArray(unknown) ? unknown.filter((one): one is string => typeof one === 'string') : [];
  const entries = refusedEntries(error);
  return entries.length || groups.length ? { entries, groups } : null;
}

/**
 * Why the server refused a whole uploaded file, in plain words, or `null` for an error that isn't about the file: too
 * big (413, or `meta.maxBytes`), not readable as CSV (`csvErrors`), a required column missing (`missingHeaders`) or too
 * many rows (`maxRows`).
 */
export function fileRefusalOf(error: unknown): string | null {
  if (!isApiError(error)) return null;
  const u = resourcesMessages.upload.refused;
  if (error.status === 413) return u.tooBig(typeof error.details.maxBytes === 'number' ? error.details.maxBytes : null);
  if (error.code !== 'VALIDATION_ERROR') return null;
  const { details } = error;
  if (typeof details.maxBytes === 'number') return u.tooBig(details.maxBytes);
  if (Array.isArray(details.missingHeaders) && details.missingHeaders.length) return u.missingColumns(details.missingHeaders.filter((one): one is string => typeof one === 'string'));
  if (Array.isArray(details.csvErrors)) {
    const line = (details.csvErrors[0] as { line?: unknown } | undefined)?.line;
    return u.notCsv(typeof line === 'number' ? line : null);
  }
  if (typeof details.maxRows === 'number') return u.tooMany(details.maxRows);
  return u.notAFile;
}

/** How many resources a `BUILDING_NOT_EMPTY` refusal says are still in the building (`meta.resourceCount`), or `null` for another error. */
export function resourcesLeft(error: unknown): number | null {
  if (!isApiError(error) || error.code !== 'BUILDING_NOT_EMPTY') return null;
  const count = error.details.resourceCount;
  return typeof count === 'number' ? count : 0;
}
