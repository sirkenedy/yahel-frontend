import { MEMBER_GUEST_UNIT_LOCKED, OU_GUEST_NO_CHILDREN, isApiError } from '@yahel/api-client';
import { unitsMessages } from './messages';

const r = unitsMessages.refused;

export type UnitChange = 'create' | 'edit' | 'move' | 'delete' | 'people';

// The backend says FORBIDDEN for the top level and Guests, which can't be changed, as well as for a caller who may not change units.
const locked: Partial<Record<UnitChange, string>> = { edit: r.editLocked, move: r.moveLocked, delete: r.deleteLocked };

/** Why the server refused a change to units, in words that say what to do. A taken name is said beside the field instead. */
export function refusalOf(error: unknown, change: UnitChange): string {
  if (!isApiError(error)) return r.server;
  if (error.isNetwork) return r.offline;
  switch (error.code) {
    case OU_GUEST_NO_CHILDREN:
      return r.guestsNoSubUnits;
    case MEMBER_GUEST_UNIT_LOCKED:
      return r.guestLocked;
    case 'RESOURCE_NOT_FOUND':
      return r.gone;
    case 'FORBIDDEN':
      return locked[change] ?? r.forbidden;
    case 'VALIDATION_ERROR':
      // A bulk move is refused this way when the unit chosen has gone.
      return change === 'move' ? r.insideItself : change === 'people' ? r.gone : r.server;
    default:
      return r.server;
  }
}

/** Why one person in a bulk move was left where they were (`failed[].code`). */
const personRefusals: Record<string, string> = { [MEMBER_GUEST_UNIT_LOCKED]: r.guestLocked, MEMBER_OWNER_PROTECTED: r.ownerProtected, MEMBER_SELF_ACTION_FORBIDDEN: r.self };
export const personRefusalOf = (code: string) => personRefusals[code] ?? r.notMovedOther;

/** Whether a refusal means the units the page shows are out of date, so they are fetched again. */
export const isStale = (error: unknown, change: UnitChange) => isApiError(error) && (error.code === 'RESOURCE_NOT_FOUND' || (change === 'people' && error.code === 'VALIDATION_ERROR'));
