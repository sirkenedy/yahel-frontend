import type { WorkspaceMember, WorkspaceUnit } from '@yahel/api-client';
import type { UnitTreeUnit } from '@yahel/ui';

export type Unit = WorkspaceUnit;

const within = (path: string, unitPath: string) => path === unitPath || path.startsWith(unitPath.endsWith('/') ? unitPath : `${unitPath}/`);

/** The organisation itself: the unit everyone without one of their own belongs to. */
export const rootOf = (units: readonly Unit[]) => units.find((unit) => !unit.parentId && !unit.isGuest) ?? units.find((unit) => !unit.parentId) ?? null;

/** The unit a person is in: the one the server names, or the organisation itself. */
export const unitOf = (member: WorkspaceMember, units: readonly Unit[]) => {
  const path = member.ou?.path ?? member.ouPath;
  return units.find((unit) => unit._id === member.ou?._id) ?? units.find((unit) => unit.path === path) ?? rootOf(units);
};

/** Whether a person is in any of the units, counting the units inside them. */
export const isInUnits = (member: WorkspaceMember, ids: readonly string[], units: readonly Unit[]) => {
  const own = unitOf(member, units);
  if (!own) return false;
  return units.filter((unit) => ids.includes(unit._id)).some((unit) => within(own.path, unit.path));
};

/** The units as a tree to pick from, each with how many of `members` are in it or the units inside it. */
export const treeOf = (units: readonly Unit[], members: readonly WorkspaceMember[], lockedLabel?: string): UnitTreeUnit[] =>
  units.map((unit) => ({
    id: unit._id,
    name: unit.name,
    parentId: unit.parentId,
    count: members.filter((member) => isInUnits(member, [unit._id], units)).length,
    locked: unit.isGuest ? lockedLabel : undefined,
  }));

/** The units as a tree to pick from, each with the count the server gave it, if it has one yet. */
export const countedTree = (units: readonly Unit[], countOf: (unit: Unit) => number | undefined, lockedLabel?: string): UnitTreeUnit[] =>
  units.map((unit) => ({ id: unit._id, name: unit.name, parentId: unit.parentId, count: countOf(unit), locked: unit.isGuest ? lockedLabel : undefined }));

/**
 * The units to ask the server for: none where the organisation itself is picked, since it holds everyone. A unit that
 * isn't the server's (the organisation stood in for a workspace with no units) can't be asked for either.
 */
export const unitFilterOf = (units: readonly Unit[], picked: readonly string[]) => {
  const root = rootOf(units);
  return picked.some((id) => id === root?._id) ? [] : picked.filter((id) => id !== ORGANISATION_UNIT);
};

/** How far down the tree a unit sits: the organisation is 0. */
export const depthOf = (unit: Unit) => (unit.path === '/' ? 0 : unit.path.split('/').filter(Boolean).length);

/** The organisation's own unit, for a workspace whose units were never set up: Google always has a top-level unit. It cannot be moved into. */
export const ORGANISATION_UNIT = 'organisation';

/** The units, or the organisation alone when the server has none. */
export const unitsOrRoot = (units: readonly Unit[], tenantId: string, organisation: string): Unit[] =>
  units.length ? [...units] : [{ _id: ORGANISATION_UNIT, tenantId, name: organisation, path: '/', parentId: null, isGuest: false, memberCount: 0 }];

/** The units someone can be moved into: never the built-in Guests unit. */
export const movableUnits = (units: readonly Unit[]) => units.filter((unit) => unit._id !== ORGANISATION_UNIT && !unit.isGuest);
