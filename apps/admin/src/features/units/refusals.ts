import { MEMBER_GUEST_UNIT_LOCKED, OU_GUEST_NO_CHILDREN, isApiError } from '@yahel/api-client';
import { unitsMessages } from './messages';

const r = unitsMessages.refused;

export type UnitChange = 'create' | 'edit' | 'move' | 'delete' | 'people';

const locked: Record<UnitChange, string> = { create: r.guestsNoSubUnits, edit: r.editLocked, move: r.moveLocked, delete: r.deleteLocked, people: r.guestLocked };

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
      return locked[change];
    case 'VALIDATION_ERROR':
      return change === 'move' ? r.insideItself : r.server;
    default:
      return r.server;
  }
}

/** Why one person in a bulk move was left where they were (`failed[].code`). */
export const personRefusalOf = (code: string) => (code === MEMBER_GUEST_UNIT_LOCKED ? r.guestLocked : r.notMovedOther);
