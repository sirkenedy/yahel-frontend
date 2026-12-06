import type { UnitNotEmptyDetails } from '@yahel/api-client';
import type { Unit } from '../../shared/units';
import { trailOf } from '../../shared/units';

export type UnitKind = 'root' | 'guest' | 'unit';

/** The organisation itself, Guests, or a unit the organisation made. Only the last can be moved, renamed or deleted. */
export const kindOf = (unit: Unit): UnitKind => (unit.isGuest ? 'guest' : unit.path === '/' || !unit.parentId ? 'root' : 'unit');

const parentIn = (unit: Unit, ids: ReadonlySet<string>) => (unit.parentId && ids.has(unit.parentId) ? unit.parentId : null);

/** The units directly inside `id` (`null` for the top), Guests first, then by name, as the prototype orders them. */
export const kidsOf = (units: readonly Unit[], id: string | null) => {
  const ids = new Set(units.map((unit) => unit._id));
  return units
    .filter((unit) => parentIn(unit, ids) === id)
    .sort((a, b) => Number(kindOf(a) === 'unit') - Number(kindOf(b) === 'unit') || a.name.localeCompare(b.name));
};

/** Every unit inside `id`, at any depth, top down. */
export const descendantsOf = (units: readonly Unit[], id: string): Unit[] => kidsOf(units, id).flatMap((kid) => [kid, ...descendantsOf(units, kid._id)]);

/** Every unit, top down, each followed by the units inside it. */
export const inOrder = (units: readonly Unit[]): Unit[] => kidsOf(units, null).flatMap((top) => [top, ...descendantsOf(units, top._id)]);

/** People in a unit and every unit inside it: the server's count when it gives one, otherwise added up from the direct counts. */
export const totalOf = (unit: Unit, units: readonly Unit[]) => unit.memberCountTotal ?? [unit, ...descendantsOf(units, unit._id)].reduce((sum, one) => sum + one.memberCount, 0);

/** Where a unit sits, without the unit itself: "Northwind Studio › Lagos office". Empty for the organisation. */
export const placeOf = (unit: Unit, units: readonly Unit[]) => {
  const parent = unit.parentId ? units.find((one) => one._id === unit.parentId) : undefined;
  return parent ? trailOf(parent, units) : '';
};

/** Whether `name` is already used by another unit directly inside `parentId`, as the server compares them. */
export const isNameTaken = (units: readonly Unit[], name: string, parentId: string | null, self?: string) =>
  units.some((unit) => unit.parentId === parentId && unit._id !== self && unit.name.trim().toLowerCase() === name.trim().toLowerCase());

export interface TreeRow {
  unit: Unit;
  depth: number;
  kind: UnitKind;
  /** How many units are directly inside it. */
  kids: number;
  isOpen: boolean;
  /** Where it sits, shown when rows are a flat list of search results. */
  place: string | null;
}

const matches = (unit: Unit, q: string, withDescription: boolean) => unit.name.toLowerCase().includes(q) || (withDescription && (unit.description ?? '').toLowerCase().includes(q));

/**
 * The rows to draw: the tree, with the units inside a folded one left out, or, while searching, every unit whose name
 * (or description, with `withDescription`) holds the words, flat and with its place.
 */
export function rowsOf(units: readonly Unit[], { q = '', closed = new Set<string>(), withDescription = false }: { q?: string; closed?: ReadonlySet<string>; withDescription?: boolean }): TreeRow[] {
  const needle = q.trim().toLowerCase();
  const row = (unit: Unit, depth: number, flat: boolean): TreeRow => {
    const kids = kidsOf(units, unit._id).length;
    return { unit, depth, kind: kindOf(unit), kids, isOpen: !closed.has(unit._id), place: flat && kindOf(unit) !== 'root' ? placeOf(unit, units) : null };
  };
  if (needle) return inOrder(units).filter((unit) => matches(unit, needle, withDescription)).map((unit) => row(unit, 0, true));
  const walk = (unit: Unit, depth: number): TreeRow[] => [row(unit, depth, false), ...(closed.has(unit._id) ? [] : kidsOf(units, unit._id).flatMap((kid) => walk(kid, depth + 1)))];
  return kidsOf(units, null).flatMap((top) => walk(top, 0));
}

/** The units that can be folded away: any but the organisation with units inside it. */
export const foldableOf = (units: readonly Unit[]) => units.filter((unit) => kindOf(unit) !== 'root' && kidsOf(units, unit._id).length > 0);

/** Why a unit can't be the new parent of `moving`, or `null` when it can. */
export const moveWhy = (moving: Unit, units: readonly Unit[], why: { guests: string; here: string; itself: string; inside: string }) => {
  const inside = new Set(descendantsOf(units, moving._id).map((unit) => unit._id));
  return (unit: Unit) => (unit.isGuest ? why.guests : unit._id === moving._id ? why.itself : inside.has(unit._id) ? why.inside : unit._id === moving.parentId ? why.here : null);
};

/** What is still in a unit that can't be deleted: the shape of the server's `OU_NOT_EMPTY` details. */
export type UnitContents = UnitNotEmptyDetails;
