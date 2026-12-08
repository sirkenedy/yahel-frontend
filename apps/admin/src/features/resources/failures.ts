import { isApiError } from '@yahel/api-client';
import { resourcesMessages } from './messages';

const m = resourcesMessages.failed;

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
    case 'FLOOR_IN_USE':
      return m.floorInUse;
    case 'FLOOR_NOT_FOUND':
      return m.floorNotFound;
    case 'BUILDING_LOCATION_INVALID':
      return m.location;
    case 'RESOURCE_NAME_TAKEN':
    case 'DUPLICATE_RECORD':
      return m.resourceNameTaken;
    case 'RESOURCE_CAPACITY_REQUIRED':
      return m.capacityRequired;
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

/**
 * The building upload or download answered 404: the backend hasn't shipped `POST /admin/buildings/import` and
 * `GET /admin/buildings/export` yet: the first is an unknown route (404, `BAD_REQUEST`), the second reads `export` as a
 * building ID (404, `RESOURCE_NOT_FOUND`). Said calmly as not available yet, not as a failure.
 */
export const isBuildingListMissing = (kind: 'resources' | 'buildings', error: unknown) =>
  kind === 'buildings' && isApiError(error) && error.status === 404 && (error.code === 'BAD_REQUEST' || error.code === 'RESOURCE_NOT_FOUND');

/** How many resources a `BUILDING_NOT_EMPTY` refusal says are still in the building (`meta.resourceCount`), or `null` for another error. */
export function resourcesLeft(error: unknown): number | null {
  if (!isApiError(error) || error.code !== 'BUILDING_NOT_EMPTY') return null;
  const count = error.details.resourceCount;
  return typeof count === 'number' ? count : 0;
}
