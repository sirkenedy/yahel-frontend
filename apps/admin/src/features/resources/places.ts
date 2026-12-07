import type { BuildingLocation, BuildingLocations, BuildingTreeBuilding } from '@yahel/api-client';

/**
 * Which buildings a list is narrowed to, as the server is asked: whole countries (`NG`), whole states (`NG-LA`) and single
 * buildings. Ticking a whole state or country sends it as one, never as a list of its buildings (backend plan §1.9).
 */
export interface Places {
  countries: string[];
  states: string[];
  buildings: string[];
}

export const noPlaces: Places = { countries: [], states: [], buildings: [] };

export const isEverywhere = (places: Places) => !places.countries.length && !places.states.length && !places.buildings.length;

/** The server's name for a state: country and subdivision codes joined (`NG-LA`). */
export const stateKey = (country: string, state: string) => `${country}-${state}`;

/** A state's or country-without-states' buildings, as the picker and the Buildings tab group them. */
export interface Region {
  key: string;
  country: string | null;
  countryName: string | null;
  /** `null` for a country without states, and for buildings with no address. */
  state: string | null;
  stateName: string | null;
  buildings: BuildingTreeBuilding[];
  resourceCount: number;
}

export const isMultiCountry = (tree: BuildingLocations) => tree.countries.length > 1;

/** Every state with buildings, in the server's order (countries and states with most buildings first), then buildings with no address. */
export function regionsOf(tree: BuildingLocations): Region[] {
  const regions: Region[] = tree.countries.flatMap((country) =>
    country.states.map((state) => ({
      key: state.state ? stateKey(country.country, state.state) : `${country.country}-`,
      country: country.country,
      countryName: country.countryName,
      state: state.state,
      stateName: state.stateName,
      buildings: state.buildings,
      resourceCount: state.resourceCount,
    })),
  );
  if (tree.withoutAddress.length) {
    regions.push({ key: 'none', country: null, countryName: null, state: null, stateName: null, buildings: tree.withoutAddress, resourceCount: tree.withoutAddress.reduce((sum, one) => sum + one.resourceCount, 0) });
  }
  return regions;
}

export const buildingsOf = (tree: BuildingLocations) => regionsOf(tree).flatMap((region) => region.buildings);

/** The buildings a choice of places covers. */
export function idsOf(tree: BuildingLocations, places: Places): Set<string> {
  const ids = new Set(places.buildings);
  for (const country of tree.countries) {
    const whole = places.countries.includes(country.country);
    for (const state of country.states) {
      if (whole || (state.state && places.states.includes(stateKey(country.country, state.state)))) for (const one of state.buildings) ids.add(one._id);
    }
  }
  return ids;
}

/**
 * The fewest places that cover the chosen buildings: a country when every building in it is chosen, else a state when
 * every building in it is, else the buildings one by one. One building alone is always sent as itself, so the server
 * can count its floors.
 */
export function placesOf(tree: BuildingLocations, chosen: ReadonlySet<string>): Places {
  if (chosen.size === 0) return noPlaces;
  if (chosen.size === 1) return { countries: [], states: [], buildings: [...chosen] };
  const places: Places = { countries: [], states: [], buildings: [] };
  for (const country of tree.countries) {
    const all = country.states.flatMap((state) => state.buildings.map((one) => one._id));
    if (all.length > 1 && all.every((id) => chosen.has(id))) {
      places.countries.push(country.country);
      continue;
    }
    for (const state of country.states) {
      const ids = state.buildings.map((one) => one._id);
      if (state.state && ids.length > 1 && ids.every((id) => chosen.has(id))) places.states.push(stateKey(country.country, state.state));
      else places.buildings.push(...ids.filter((id) => chosen.has(id)));
    }
  }
  places.buildings.push(...tree.withoutAddress.filter((one) => chosen.has(one._id)).map((one) => one._id));
  return places;
}

/** How a choice of places reads on its button: one building's name, a whole country or state, or how many buildings. */
export function placesLabel(tree: BuildingLocations, places: Places, words: { all: string; allOf: (place: string) => string; buildings: (count: number) => string }) {
  if (isEverywhere(places)) return words.all;
  const ids = idsOf(tree, places);
  if (ids.size === 1) {
    const [id] = [...ids];
    return buildingsOf(tree).find((one) => one._id === id)?.name ?? words.buildings(1);
  }
  if (places.countries.length === 1 && !places.states.length && !places.buildings.length) {
    return words.allOf(tree.countries.find((one) => one.country === places.countries[0])?.countryName ?? places.countries[0]!);
  }
  if (places.states.length === 1 && !places.countries.length && !places.buildings.length) {
    const region = regionsOf(tree).find((one) => one.key === places.states[0]);
    return words.allOf(region?.stateName ?? places.states[0]!);
  }
  return words.buildings(ids.size);
}

/** Whether all, some or none of a group of buildings are chosen. */
export function tickOf(ids: readonly string[], chosen: ReadonlySet<string>): 'all' | 'some' | 'none' {
  const ticked = ids.filter((id) => chosen.has(id)).length;
  return ticked === 0 ? 'none' : ticked === ids.length ? 'all' : 'some';
}

/** One line of the picker's tree: a country, a state (or a country's buildings with no states), or a building. */
export interface PickerRow {
  kind: 'country' | 'state' | 'building';
  key: string;
  depth: number;
  label: string;
  /** Every building the row stands for. */
  ids: string[];
  buildingCount: number;
  resourceCount: number;
  building?: BuildingTreeBuilding;
  /** A state's or country's row can be opened to show what is inside it. */
  isOpen?: boolean;
}

const matches = (query: string, ...texts: (string | null | undefined)[]) => texts.some((text) => text?.toLowerCase().includes(query));

/**
 * The picker's tree as rows, folded as `open` says. With more than one country, countries come first and hold their
 * states; with one, the states are the top level. A search shows every match open: a country or state that matches
 * shows all its buildings, and a building matches by name, ID or city.
 */
export function pickerRows(tree: BuildingLocations, query: string, open: ReadonlySet<string>, noAddressLabel: string): PickerRow[] {
  const q = query.trim().toLowerCase();
  const multi = isMultiCountry(tree);
  const rows: PickerRow[] = [];
  const buildingRows = (buildings: BuildingTreeBuilding[], depth: number) =>
    buildings.map((one): PickerRow => ({ kind: 'building', key: one._id, depth, label: one.name, ids: [one._id], buildingCount: 1, resourceCount: one.resourceCount, building: one }));
  const found = (buildings: BuildingTreeBuilding[], whole: boolean) => (!q || whole ? buildings : buildings.filter((one) => matches(q, one.name, one.code, one.city)));

  for (const country of tree.countries) {
    const countryHit = Boolean(q) && multi && matches(q, country.countryName);
    const states = country.states
      .map((state) => {
        const whole = countryHit || (Boolean(q) && matches(q, state.stateName));
        return { state, buildings: found(state.buildings, whole) };
      })
      .filter((one) => one.buildings.length);
    if (!states.length) continue;
    const countryKey = `c:${country.country}`;
    const countryOpen = Boolean(q) || !multi || open.has(countryKey);
    const depth = multi ? 1 : 0;
    if (multi) {
      rows.push({ kind: 'country', key: countryKey, depth: 0, label: country.countryName, ids: country.states.flatMap((one) => one.buildings.map((b) => b._id)), buildingCount: country.buildingCount, resourceCount: country.resourceCount, isOpen: countryOpen });
    }
    if (!countryOpen) continue;
    for (const { state, buildings } of states) {
      if (!state.state) {
        rows.push(...buildingRows(buildings, depth));
        continue;
      }
      const key = `s:${stateKey(country.country, state.state)}`;
      const stateOpen = Boolean(q) || open.has(key);
      rows.push({ kind: 'state', key, depth, label: state.stateName ?? state.state, ids: state.buildings.map((one) => one._id), buildingCount: state.buildingCount, resourceCount: state.resourceCount, isOpen: stateOpen });
      if (stateOpen) rows.push(...buildingRows(buildings, depth + 1));
    }
  }
  const homeless = found(tree.withoutAddress, Boolean(q) && matches(q, noAddressLabel));
  if (homeless.length) {
    const key = 's:none';
    const isOpen = Boolean(q) || open.has(key);
    rows.push({ kind: 'state', key, depth: 0, label: noAddressLabel, ids: tree.withoutAddress.map((one) => one._id), buildingCount: tree.withoutAddress.length, resourceCount: tree.withoutAddress.reduce((sum, one) => sum + one.resourceCount, 0), isOpen });
    if (isOpen) rows.push(...buildingRows(homeless, 1));
  }
  return rows;
}

/** The rows that must be open to show one building: its country (with more than one) and its state. */
export function pathTo(tree: BuildingLocations, buildingId: string): string[] {
  for (const country of tree.countries) {
    for (const state of country.states) {
      if (!state.buildings.some((one) => one._id === buildingId)) continue;
      return [...(isMultiCountry(tree) ? [`c:${country.country}`] : []), ...(state.state ? [`s:${stateKey(country.country, state.state)}`] : [])];
    }
  }
  return tree.withoutAddress.some((one) => one._id === buildingId) ? ['s:none'] : [];
}

/** Where a building is, for a row: "Lekki, Lagos", with the country when the organisation spans several. */
export function placeLine(location: Pick<BuildingLocation, 'city' | 'stateName' | 'countryName'> | null, withCountry: boolean) {
  if (!location) return null;
  return [location.city, location.stateName, withCountry ? location.countryName : null].filter(Boolean).join(', ');
}

/** What a country calls its first-level divisions, where it is known; otherwise a word that fits most. */
const stateWords: Record<string, string> = {
  AU: 'State or territory',
  BR: 'State',
  CA: 'Province or territory',
  CN: 'Province',
  DE: 'State',
  EG: 'Governorate',
  ES: 'Province',
  FR: 'Region',
  GB: 'Nation',
  GH: 'Region',
  IE: 'County',
  IN: 'State',
  IT: 'Region',
  JP: 'Prefecture',
  KE: 'County',
  MX: 'State',
  NG: 'State',
  NZ: 'Region',
  SN: 'Region',
  US: 'State',
  ZA: 'Province',
};

export const STATE_WORD = 'State, region or province';

export const stateWordOf = (country: string | null) => (country ? (stateWords[country] ?? STATE_WORD) : 'State');

/** What a country calls its postal code, where it is known. */
const postalWords: Record<string, string> = { GB: 'Postcode', GH: 'Digital address', IE: 'Eircode', IN: 'PIN code', US: 'ZIP code' };

export const postalWordOf = (country: string | null, fallback: string) => (country ? (postalWords[country] ?? fallback) : fallback);

const partOf = (zone: string, style: 'longGeneric' | 'shortOffset', at: Date) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: style }).formatToParts(at).find((part) => part.type === 'timeZoneName')?.value;

/** A time zone as people say it, with its offset now: "West Africa Time (GMT+1)". The IANA name if the browser can't name it. */
export function timeZoneLabel(zone: string, at = new Date()) {
  try {
    const name = partOf(zone, 'longGeneric', at);
    const raw = partOf(zone, 'shortOffset', at);
    const offset = raw === 'GMT' ? 'GMT+0' : raw;
    if (!name) return zone;
    return offset && !name.startsWith('GMT') ? `${name} (${offset})` : (offset ?? name);
  } catch {
    return zone;
  }
}
