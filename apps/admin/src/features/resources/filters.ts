import type { BuildingLocations, ResourceCategory, ResourceListQuery } from '@yahel/api-client';
import { idsOf, isEverywhere, noPlaces } from './places';
import type { Places } from './places';

export const kinds = ['all', 'rooms', 'equipment'] as const;
export type Kind = (typeof kinds)[number];

const categoryOf: Record<Kind, ResourceCategory | undefined> = { all: undefined, rooms: 'meeting_space', equipment: 'equipment' };

/** What the Rooms and equipment list is narrowed to. The floor counts only while one building is chosen; `others` is the resources in no building. */
export interface RoomsFilter {
  q: string;
  kind: Kind;
  places: Places;
  floor: string | null;
  others: boolean;
}

export const noFilter: RoomsFilter = { q: '', kind: 'all', places: noPlaces, floor: null, others: false };

export const isFiltered = (filter: RoomsFilter) => Boolean(filter.q.trim()) || filter.kind !== 'all' || !isEverywhere(filter.places) || filter.others;

/** The one building a choice of places comes to, if it comes to exactly one. */
export function oneBuildingOf(tree: BuildingLocations | undefined, places: Places): string | null {
  if (!tree) return places.buildings.length === 1 && !places.countries.length && !places.states.length ? places.buildings[0]! : null;
  const ids = idsOf(tree, places);
  return ids.size === 1 ? [...ids][0]! : null;
}

/** The list query for a filter, as the server reads it. `search` is what was typed once typing paused. */
export function listQueryOf(filter: RoomsFilter, search: string, oneBuilding: string | null): ResourceListQuery {
  return {
    search: search.trim() || undefined,
    category: categoryOf[filter.kind],
    countries: filter.places.countries,
    states: filter.places.states,
    buildingIds: filter.places.buildings,
    floorIds: oneBuilding && filter.floor ? [filter.floor] : undefined,
    hasBuilding: filter.others ? false : undefined,
  };
}

/** The counts' query: the same filters, as the chips count each group without its own. */
export const countsQueryOf = (filter: RoomsFilter, search: string, oneBuilding: string | null): ResourceListQuery => listQueryOf(filter, search, oneBuilding);

/** The filter an address carries (`?kind=rooms&b=…&fl=…`, `?others=true`), each list comma-separated. */
export interface RoomsSearch {
  q?: string;
  kind?: Exclude<Kind, 'all'>;
  c?: string;
  s?: string;
  b?: string;
  fl?: string;
  others?: boolean;
}

const csv = (value: string | undefined) => (value ? value.split(',').filter(Boolean) : []);
const joined = (values: readonly string[]) => (values.length ? values.join(',') : undefined);

/** Resources in no building can't also be in a place, so `others` drops any places an address names with it. */
export const filterOf = (search: RoomsSearch): RoomsFilter => ({
  q: search.q ?? '',
  kind: search.kind ?? 'all',
  places: search.others ? noPlaces : { countries: csv(search.c), states: csv(search.s), buildings: csv(search.b) },
  floor: search.others ? null : (search.fl ?? null),
  others: Boolean(search.others),
});

export const searchOf = (filter: RoomsFilter): RoomsSearch => ({
  q: filter.q || undefined,
  kind: filter.kind === 'all' ? undefined : filter.kind,
  c: joined(filter.places.countries),
  s: joined(filter.places.states),
  b: joined(filter.places.buildings),
  fl: filter.floor ?? undefined,
  others: filter.others || undefined,
});

const ID = /^[\w-]+$/;
/** An id made of digits alone comes back from the address as a number. */
const textOf = (value: unknown) => (typeof value === 'number' ? String(value) : value);
const isList = (value: unknown): value is string => typeof value === 'string' && value.split(',').every((part) => ID.test(part));

/** Reads the filter from an address, dropping anything that isn't shaped as one. */
export function validateRoomsSearch(search: Record<string, unknown>): RoomsSearch {
  return {
    q: typeof search.q === 'string' && search.q ? search.q : undefined,
    kind: search.kind === 'rooms' || search.kind === 'equipment' ? search.kind : undefined,
    c: isList(search.c) ? search.c : undefined,
    s: isList(search.s) ? search.s : undefined,
    b: isList(textOf(search.b)) ? (textOf(search.b) as string) : undefined,
    fl: isList(textOf(search.fl)) ? (textOf(search.fl) as string) : undefined,
    others: search.others === true || search.others === 'true' ? true : undefined,
  };
}
