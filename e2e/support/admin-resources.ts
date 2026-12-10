import type { Page, Route } from '@playwright/test';
import type { Building, BuildingImportRow, BuildingLocations, BuildingTreeBuilding, CreateBuildingBody, ExternalBooker, ImportReport, ImportReportRow, ResourceDetails, ResourceFeature, ResourceImportRow, RoomSettings } from '../../packages/api-client/src/types';
import { northwind, units } from './admin-console-fixtures';
import { requestId } from './api';

/**
 * Stands in for the backend's Buildings and resources routes (`/v1/admin/buildings`, `resources`, `resource-features`,
 * `room-settings`). The buildings answer as the shipped backend does (its answers are checked against the API description
 * in `e2e/resources-contract.spec.ts`); the building upload and download, and everything else, follow the backend plan's
 * contract (`directory/plans/buildings-and-resources-plan.md` §3–§4) until those routes ship. `buildingLists: 'missing'`
 * answers those two as the backend does today. Two organisations: the board's two buildings, and the thirty-building bank.
 */
export type ResourcesDataset = 'board' | 'bank' | 'empty';

export interface ResourcesOptions {
  /** Which organisation: the board's (Lagos HQ and Abuja hub), the thirty-building bank, or none yet. */
  resources?: ResourcesDataset;
  /** Abuja hub has no address, as board 27 draws it. */
  resourcesMissingAddress?: boolean;
  /** `missing`: the building upload and download answer 404, as the backend does until they ship. */
  buildingLists?: 'planned' | 'missing';
}

interface Place {
  country: string;
  countryName: string;
  state: string;
  stateName: string;
}

/** The reference places the mock knows, beyond the accounts mock's: enough states for every building here and the Ghana and Kenya forms. */
const places: Record<string, Place> = {
  'NG-LA': { country: 'NG', countryName: 'Nigeria', state: 'LA', stateName: 'Lagos' },
  'NG-FC': { country: 'NG', countryName: 'Nigeria', state: 'FC', stateName: 'Abuja Federal Capital Territory' },
  'NG-RI': { country: 'NG', countryName: 'Nigeria', state: 'RI', stateName: 'Rivers' },
  'NG-OY': { country: 'NG', countryName: 'Nigeria', state: 'OY', stateName: 'Oyo' },
  'NG-KN': { country: 'NG', countryName: 'Nigeria', state: 'KN', stateName: 'Kano' },
  'NG-EN': { country: 'NG', countryName: 'Nigeria', state: 'EN', stateName: 'Enugu' },
  'NG-KD': { country: 'NG', countryName: 'Nigeria', state: 'KD', stateName: 'Kaduna' },
  'NG-ED': { country: 'NG', countryName: 'Nigeria', state: 'ED', stateName: 'Edo' },
  'NG-PL': { country: 'NG', countryName: 'Nigeria', state: 'PL', stateName: 'Plateau' },
  'NG-CR': { country: 'NG', countryName: 'Nigeria', state: 'CR', stateName: 'Cross River' },
  'NG-OG': { country: 'NG', countryName: 'Nigeria', state: 'OG', stateName: 'Ogun' },
  'GH-AA': { country: 'GH', countryName: 'Ghana', state: 'AA', stateName: 'Greater Accra' },
  'GH-AH': { country: 'GH', countryName: 'Ghana', state: 'AH', stateName: 'Ashanti' },
  'KE-30': { country: 'KE', countryName: 'Kenya', state: '30', stateName: 'Nairobi' },
};
const zones: Record<string, string> = { NG: 'Africa/Lagos', GH: 'Africa/Accra', KE: 'Africa/Nairobi', GB: 'Europe/London', US: 'America/New_York', CA: 'America/Toronto', JM: 'America/Jamaica' };
const countryNames: Record<string, string> = { NG: 'Nigeria', GH: 'Ghana', KE: 'Kenya', GB: 'United Kingdom', US: 'United States', CA: 'Canada', JM: 'Jamaica' };

const id = (prefix: string, n: number) => `${prefix}${String(n).padStart(24 - prefix.length, '0')}`;
const at = '2026-12-07T09:00:00.000Z';
const floorsNamed = (names: string[], building: number) => names.map((name, index) => ({ _id: id('6510', building * 100 + index), name }));
const floorWord = (code: string) => (code === 'G' ? 'Ground floor' : `Floor ${code}`);

function building(n: number, name: string, code: string, key: string, city: string, floors: string[], extra: Partial<Building['location']> = {}): Building {
  const place = places[key]!;
  return {
    _id: id('6500', n),
    tenant: northwind.tenantId,
    name,
    code,
    description: null,
    location: { country: place.country, countryName: place.countryName, state: place.state, stateName: place.stateName, city, street: null, area: null, postalCode: null, pin: null, ...extra },
    timeZone: zones[place.country]!,
    floors: floorsNamed(floors.map(floorWord), n),
    resourceCount: 0,
    createdAt: at,
    updatedAt: at,
  };
}

export const featureIds = { screen: id('6520', 1), meet: id('6520', 2), wb: id('6520', 3), phone: id('6520', 4), access: id('6520', 5) } as const;

const starterFeatures = (): Omit<ResourceFeature, 'usedBy'>[] => [
  { _id: featureIds.screen, name: 'TV screen', type: 'other' },
  { _id: featureIds.meet, name: 'Yahel Meet kit', type: 'video_conferencing' },
  { _id: featureIds.wb, name: 'Whiteboard', type: 'other' },
  { _id: featureIds.phone, name: 'Conference phone', type: 'telephony' },
  { _id: featureIds.access, name: 'Step-free access', type: 'other' },
];

/** A resource as the mock keeps it: ids for the building, floor and features, as the backend stores them. */
interface Stored {
  _id: string;
  category: ResourceDetails['category'];
  name: string;
  type: string | null;
  building: string;
  floor: string;
  section: string | null;
  capacity: number | null;
  features: string[];
  description: string | null;
  adminNote: string | null;
  email: string;
  booking: ResourceDetails['booking'];
  createdAt: string;
}

const booking = (patch: Partial<ResourceDetails['booking']> = {}): ResourceDetails['booking'] => ({ access: 'everyone', groups: [], units: [], maxDuration: null, horizon: null, externalBookers: [], ...patch });

export const boardIds = { hq: id('6500', 1), abuja: id('6500', 2), lagoon: id('6530', 1), harmattan: id('6530', 2), booth: id('6530', 3), boardroom: id('6530', 4), projector: id('6530', 5) } as const;

function boardData(missingAddress: boolean) {
  const hq = building(1, 'Lagos HQ', 'LOS-HQ', 'NG-LA', 'Lekki', ['G', '1', '2'], { street: '12 Admiralty Way', area: 'Lekki Phase 1', postalCode: '106104', pin: { lat: 6.4474, lng: 3.4723 } });
  hq.description = 'Head office';
  const abuja = building(2, 'Abuja hub', 'ABV-01', 'NG-FC', 'Abuja', ['G', '1']);
  if (missingAddress) abuja.location = null;
  const floor = (b: Building, name: string) => b.floors.find((one) => one.name === name)!._id;
  const resources: Stored[] = [
    { _id: boardIds.lagoon, category: 'meeting_space', name: 'Lagoon', type: 'Meeting room', building: hq._id, floor: floor(hq, 'Floor 2'), section: 'East wing', capacity: 8, features: [featureIds.screen, featureIds.meet, featureIds.wb], description: 'Glass room next to the kitchen, one table for 8.', adminNote: 'Screen remote is in the drawer.', email: '', booking: booking({ externalBookers: [{ kind: 'domain', value: 'mabi.example' }, { kind: 'person', value: 'tolu.ade@mail.example' }] }), createdAt: at },
    { _id: boardIds.harmattan, category: 'meeting_space', name: 'Harmattan', type: 'Meeting room', building: hq._id, floor: floor(hq, 'Floor 1'), section: null, capacity: 4, features: [featureIds.wb], description: 'Small room for quick catch-ups.', adminNote: null, email: '', booking: booking(), createdAt: at },
    { _id: boardIds.booth, category: 'meeting_space', name: 'Focus booth 1', type: 'Phone booth', building: hq._id, floor: floor(hq, 'Ground floor'), section: null, capacity: 1, features: [featureIds.phone], description: 'For calls. Book up to an hour.', adminNote: null, email: '', booking: booking({ maxDuration: '1h' }), createdAt: at },
    { _id: boardIds.boardroom, category: 'meeting_space', name: 'Boardroom', type: 'Boardroom', building: abuja._id, floor: floor(abuja, 'Floor 1'), section: null, capacity: 14, features: [featureIds.screen, featureIds.meet, featureIds.phone, featureIds.access], description: 'Big table, good for client visits.', adminNote: null, email: '', booking: booking({ access: 'selected', units: [units.lagos._id] }), createdAt: at },
    { _id: boardIds.projector, category: 'equipment', name: 'Epson projector', type: 'Projector', building: hq._id, floor: floor(hq, 'Floor 2'), section: null, capacity: null, features: [], description: 'Portable. Collect from reception.', adminNote: null, email: '', booking: booking(), createdAt: at },
  ];
  return { buildings: [hq, abuja], resources };
}

/** The thirty buildings of the bank example (page 4): 27 in Nigeria, 2 in Ghana and 1 in Kenya, 251 resources. */
const bank: [string, string, string, string, string, number, number][] = [
  ['Marina HQ', 'LOS-MAR', 'Lagos', 'NG-LA', '35 Marina', 7, 40],
  ['Victoria Island', 'LOS-VI', 'Victoria Island', 'NG-LA', '1 Adeola Odeku Street', 4, 14],
  ['Ikoyi', 'LOS-IKY', 'Ikoyi', 'NG-LA', '12 Awolowo Road', 3, 12],
  ['Lekki Phase 1', 'LOS-LKK', 'Lekki', 'NG-LA', '12 Admiralty Way', 3, 11],
  ['Ikeja GRA', 'LOS-IKJ', 'Ikeja', 'NG-LA', '8 Isaac John Street', 3, 10],
  ['Yaba', 'LOS-YAB', 'Yaba', 'NG-LA', '4 Herbert Macaulay Way', 2, 8],
  ['Surulere', 'LOS-SUR', 'Surulere', 'NG-LA', '20 Adeniran Ogunsanya', 2, 7],
  ['Apapa', 'LOS-APA', 'Apapa', 'NG-LA', '2 Warehouse Road', 2, 9],
  ['Festac', 'LOS-FES', 'Festac', 'NG-LA', '1st Avenue', 2, 7],
  ['Central Business District', 'ABV-CBD', 'Abuja', 'NG-FC', 'Plot 1, Constitution Avenue', 5, 18],
  ['Wuse 2', 'ABV-WS2', 'Abuja', 'NG-FC', 'Plot 5, Aminu Kano Crescent', 2, 8],
  ['Garki', 'ABV-GRK', 'Abuja', 'NG-FC', '17 Ahmadu Bello Way', 2, 6],
  ['Maitama', 'ABV-MTM', 'Abuja', 'NG-FC', '3 IBB Way', 2, 7],
  ['Trans Amadi', 'PHC-TRA', 'Port Harcourt', 'NG-RI', '10 Trans Amadi Road', 3, 10],
  ['Aba Road', 'PHC-ABA', 'Port Harcourt', 'NG-RI', '24 Aba Road', 2, 6],
  ['Old GRA', 'PHC-GRA', 'Port Harcourt', 'NG-RI', '5 Forces Avenue', 2, 5],
  ['Ring Road', 'IBA-RNG', 'Ibadan', 'NG-OY', '1 Ring Road', 2, 7],
  ['Bodija', 'IBA-BDJ', 'Ibadan', 'NG-OY', '6 Awolowo Avenue', 1, 4],
  ['Bompai', 'KAN-BMP', 'Kano', 'NG-KN', '8 Bompai Road', 2, 6],
  ['Murtala Mohammed Way', 'KAN-MMW', 'Kano', 'NG-KN', '20 Murtala Mohammed Way', 1, 4],
  ['Okpara Avenue', 'ENU-OKP', 'Enugu', 'NG-EN', '45 Okpara Avenue', 2, 6],
  ['Independence Layout', 'ENU-IND', 'Enugu', 'NG-EN', '2 Nike Lake Road', 1, 4],
  ['Ahmadu Bello Way', 'KAD-ABW', 'Kaduna', 'NG-KD', '14 Ahmadu Bello Way', 2, 5],
  ['Akpakpava', 'BEN-AKP', 'Benin City', 'NG-ED', '70 Akpakpava Road', 2, 5],
  ['Beach Road', 'JOS-BCH', 'Jos', 'NG-PL', '3 Beach Road', 1, 4],
  ['Marian Road', 'CAL-MRN', 'Calabar', 'NG-CR', '50 Marian Road', 1, 4],
  ['Kuto', 'ABK-KUT', 'Abeokuta', 'NG-OG', '1 Kuto Road', 1, 3],
  ['Osu', 'ACC-OSU', 'Accra', 'GH-AA', '12 Oxford Street', 2, 6],
  ['Airport City', 'ACC-APC', 'Accra', 'GH-AA', '4 Liberation Road', 3, 8],
  ['Westlands', 'NBO-WST', 'Nairobi', 'KE-30', '20 Waiyaki Way', 3, 7],
];
const roomNames = ['Niger', 'Benue', 'Osun', 'Ogun', 'Kaduna', 'Sokoto', 'Cross', 'Imo', 'Anambra', 'Kwara', 'Gongola', 'Yobe', 'Ethiope', 'Okpara', 'Zuma', 'Aso', 'Olumo', 'Idanre', 'Obudu', 'Yankari', 'Kainji', 'Shiroro', 'Jebba', 'Lokoja'];
const kit: [string, string][] = [
  ['Projector', 'Projector'],
  ['Pool car', 'Car'],
  ['Video kit', 'Camera'],
];
const featureSets = [[featureIds.screen, featureIds.meet], [featureIds.wb], [featureIds.screen, featureIds.meet, featureIds.phone], [featureIds.wb, featureIds.screen], [], [featureIds.screen, featureIds.meet, featureIds.wb, featureIds.access]];
const seats = [6, 8, 4, 10, 12, 6, 20, 8];

export const bankIds = { marina: id('6500', 101), transAmadi: id('6500', 114), osu: id('6500', 128) } as const;

function bankData() {
  const buildings = bank.map(([name, code, city, key, street, floorCount], index) => building(101 + index, name, code, key, city, ['G', ...Array.from({ length: floorCount - 1 }, (_, k) => String(k + 1))], { street }));
  const resources: Stored[] = [];
  let n = 1000;
  bank.forEach(([, , , , , , count], i) => {
    const b = buildings[i]!;
    for (let j = 0; j < count; j += 1) {
      const isKit = j % 7 === 6;
      const isBooth = !isKit && j % 5 === 4;
      const big = j === 0 && count > 10;
      const [kitName, kitType] = kit[Math.floor(j / 7) % 3]!;
      n += 1;
      resources.push({
        _id: id('6530', n),
        category: isKit ? 'equipment' : 'meeting_space',
        name: isKit ? `${kitName} ${Math.floor(j / 7) + 1}` : isBooth ? `Focus booth ${Math.ceil(j / 5)}` : `${roomNames[(i * 5 + j) % roomNames.length]}${j >= roomNames.length ? ' 2' : ''}`,
        type: isKit ? kitType : isBooth ? 'Phone booth' : big ? 'Boardroom' : 'Meeting room',
        building: b._id,
        floor: b.floors[(j + 1) % b.floors.length]!._id,
        section: null,
        capacity: isKit ? null : isBooth ? 1 : big ? 18 : seats[(i + j) % seats.length]!,
        features: isKit ? [] : featureSets[(i + j) % featureSets.length]!,
        description: null,
        adminNote: null,
        email: '',
        booking: booking(),
        createdAt: at,
      });
    }
  });
  return { buildings, resources };
}

interface State {
  buildings: Building[];
  resources: Stored[];
  features: Omit<ResourceFeature, 'usedBy'>[];
  settings: RoomSettings;
  made: number;
}

const states = new WeakMap<object, State>();

const floorCode = (name: string) => (/^(g|ground|ground floor)$/i.test(name.trim()) ? 'G' : (/-?\d+/.exec(name)?.[0] ?? name));
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** The mock's state for a page, made on first use from the options. Exported so a test can read what the server holds. */
export function resourcesStateOf(page: object, options: ResourcesOptions): State {
  let state = states.get(page);
  if (!state) {
    const data = options.resources === 'empty' ? { buildings: [], resources: [] } : options.resources === 'bank' ? bankData() : boardData(Boolean(options.resourcesMissingAddress));
    state = {
      ...data,
      features: starterFeatures(),
      settings: { release: { enabled: true, noCheckInAfterMinutes: 10, releaseDeclinedRecurring: true, emailOrganiser: true, neverRelease: [] }, limits: { maxDuration: '4h', horizon: '6m' }, newResourceAccess: 'everyone' },
      made: 0,
    };
    for (const one of state.resources) one.email = addressFor(state, one.name, one.building);
    states.set(page, state);
  }
  return state;
}

function addressFor(state: State, name: string, buildingId: string) {
  const code = state.buildings.find((one) => one._id === buildingId)?.code.toLowerCase() ?? 'x';
  const base = `${slug(name) || 'resource'}.${code}`;
  let candidate = `${base}@resource.${northwind.domain}`;
  for (let n = 2; state.resources.some((one) => one.email === candidate); n += 1) candidate = `${base}-${n}@resource.${northwind.domain}`;
  return candidate;
}

const ok = (route: Route, data: unknown, meta: Record<string, unknown> = {}) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, meta: { requestId, ...meta } }) });
const fail = (route: Route, status: number, code: string, meta: Record<string, unknown> = {}) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code, message: `Server said: ${code}` }, meta: { ...meta, requestId } }) });
const csv = (value: string | null) => (value ? value.split(',').filter(Boolean) : []);

function pageOf<T>(items: T[], query: URLSearchParams) {
  const limit = Number(query.get('limit') ?? 20);
  const page = Math.max(1, Number(query.get('page') ?? 1));
  const totalPages = Math.max(1, Math.ceil(items.length / limit));
  return { items: items.slice((page - 1) * limit, page * limit), meta: { page, limit, total: items.length, totalPages, nextPage: page < totalPages ? page + 1 : null, previousPage: page > 1 ? page - 1 : null } };
}

function counted(state: State) {
  for (const one of state.buildings) one.resourceCount = state.resources.filter((resource) => resource.building === one._id).length;
}

function shown(state: State, stored: Stored): ResourceDetails {
  const b = state.buildings.find((one) => one._id === stored.building)!;
  const floor = b.floors.find((one) => one._id === stored.floor) ?? b.floors[0]!;
  const calendarName = [b.name, floorCode(floor.name), stored.section, stored.name].filter(Boolean).join('-') + (stored.category === 'meeting_space' && stored.capacity ? ` (${stored.capacity})` : '');
  return {
    _id: stored._id,
    category: stored.category,
    name: stored.name,
    type: stored.type,
    location: { building: { _id: b._id, name: b.name, code: b.code }, floor, section: stored.section },
    capacity: stored.capacity,
    features: stored.features.map((fid) => state.features.find((one) => one._id === fid)).filter((one): one is NonNullable<typeof one> => Boolean(one)),
    description: stored.description,
    adminNote: stored.adminNote,
    calendarName,
    email: stored.email,
    booking: structuredClone(stored.booking),
    createdBy: null,
    createdAt: stored.createdAt,
    upcomingBookings: null,
    usage: null,
  };
}

/** Buildings ordered as the picker's tree orders them (countries and states with most buildings first), then by name. */
function placeOrder(state: State) {
  const order = new Map<string, number>();
  const located = tree(state);
  let n = 0;
  for (const country of located.countries) for (const region of country.states) for (const one of region.buildings) order.set(one._id, n++);
  return (a: Building, b: Building) => (order.get(a._id) ?? 1e6) - (order.get(b._id) ?? 1e6) || a.name.localeCompare(b.name);
}

/** Whether a building is within the chosen places: any of the countries, the states (`NG-LA`) or the buildings. */
function inPlaces(b: Building, query: URLSearchParams) {
  const countries = csv(query.get('countries'));
  const statePairs = csv(query.get('states'));
  const ids = csv(query.get('buildingIds'));
  if (!countries.length && !statePairs.length && !ids.length) return true;
  return ids.includes(b._id) || (b.location !== null && (countries.includes(b.location.country) || statePairs.includes(`${b.location.country}-${b.location.state}`)));
}

function matchResources(state: State, query: URLSearchParams, drop: 'category' | 'floorIds' | null = null) {
  const search = query.get('search')?.trim().toLowerCase();
  const category = drop === 'category' ? null : query.get('category');
  const floors = drop === 'floorIds' ? [] : csv(query.get('floorIds'));
  const features = csv(query.get('featureIds'));
  return state.resources.filter((one) => {
    const b = state.buildings.find((known) => known._id === one.building)!;
    const names = one.features.map((fid) => state.features.find((f) => f._id === fid)?.name ?? '');
    return (
      inPlaces(b, query) &&
      (!category || one.category === category) &&
      (!floors.length || floors.includes(one.floor)) &&
      (!features.length || features.every((fid) => one.features.includes(fid))) &&
      (!search || [one.name, one.type, ...names].some((text) => text?.toLowerCase().includes(search)))
    );
  });
}

function tree(state: State): BuildingLocations {
  counted(state);
  const leaf = (b: Building): BuildingTreeBuilding => ({ _id: b._id, name: b.name, code: b.code, city: b.location?.city ?? null, resourceCount: b.resourceCount });
  const located = state.buildings.filter((one) => one.location);
  const countries = [...new Set(located.map((one) => one.location!.country))].map((country) => {
    const inCountry = located.filter((one) => one.location!.country === country);
    const stateCodes = [...new Set(inCountry.map((one) => one.location!.state))];
    const statesHere = stateCodes
      .map((code) => {
        const here = inCountry.filter((one) => one.location!.state === code).sort((a, b) => a.name.localeCompare(b.name));
        return { state: code, stateName: here[0]!.location!.stateName, buildingCount: here.length, resourceCount: here.reduce((sum, one) => sum + one.resourceCount, 0), buildings: here.map(leaf) };
      })
      .sort((a, b) => b.buildingCount - a.buildingCount || (a.stateName ?? '').localeCompare(b.stateName ?? ''));
    return { country, countryName: inCountry[0]!.location!.countryName, buildingCount: inCountry.length, resourceCount: inCountry.reduce((sum, one) => sum + one.resourceCount, 0), states: statesHere };
  });
  countries.sort((a, b) => b.buildingCount - a.buildingCount || a.countryName.localeCompare(b.countryName));
  const homeless = state.buildings.filter((one) => !one.location).map(leaf);
  return { buildingCount: state.buildings.length, resourceCount: state.resources.length, countries, withoutAddress: homeless };
}

/** Checks a location as the backend does: a known country, a state of it where it has states, and one of its zones. */
function locationOf(input: { country?: string; state?: string; city?: string; street?: string; area?: string; postalCode?: string; pin?: { lat: number; lng: number } } | undefined, timeZone: string | undefined): Building['location'] | 'invalid' {
  if (!input?.country || !countryNames[input.country] || !input.city?.trim()) return 'invalid';
  const hasStates = Object.values(places).some((one) => one.country === input.country) || ['GB', 'US', 'CA'].includes(input.country);
  const place = places[`${input.country}-${input.state}`];
  if (hasStates && !place && !['GB', 'US', 'CA'].includes(input.country)) return 'invalid';
  if (timeZone && timeZone !== zones[input.country]) return 'invalid';
  return {
    country: input.country,
    countryName: countryNames[input.country]!,
    state: input.state ?? null,
    stateName: place?.stateName ?? input.state ?? null,
    city: input.city.trim(),
    street: input.street ?? null,
    area: input.area ?? null,
    postalCode: input.postalCode ?? null,
    pin: input.pin ?? null,
  };
}

/** The reference states the console asks for, with the places above added to the accounts mock's. */
async function referenceStates(route: Route) {
  const country = /\/countries\/public\/(\w+)\/states$/.exec(new URL(route.request().url()).pathname)?.[1];
  if (!country) return route.fallback();
  const extra = Object.values(places).filter((one) => one.country === country).map((one) => ({ name: one.stateName, isoCode: one.state, countryCode: country }));
  if (!extra.length) return route.fallback();
  return ok(route, extra);
}

/** Registers the Buildings and resources routes on a page. Called by `mockAdminConsole`, after the accounts mock so these are asked first. */
export async function mockResources(page: Page, options: ResourcesOptions, record: (call: { method: string; path: string; body: unknown }) => void) {
  await page.route('**/api/v1/countries/public/*/states', referenceStates);
  await page.route(/\/api\/v1\/admin\/(buildings|resources|resource-features|room-settings)(\/|$|\?)/, async (route) => {
    const request = route.request();
    if (request.headers()['x-yahel-client'] !== 'web') return route.fallback();
    if (!request.headers()['authorization']?.startsWith('Bearer ')) return fail(route, 401, 'SESSION_EXPIRED');
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1\/admin/, '');
    const method = request.method();
    const body = (method === 'GET' ? null : (request.postDataJSON() ?? null)) as Record<string, unknown> | null;
    record({ method, path: `/v1/admin${path}`, body });
    const state = resourcesStateOf(page, options);
    counted(state);
    const query = url.searchParams;

    // --- buildings ---
    if (path === '/buildings' && method === 'GET') {
      const search = query.get('search')?.trim().toLowerCase();
      const hasAddress = query.get('hasAddress');
      const found = state.buildings
        .filter((one) => inPlaces(one, query) && (hasAddress === null || Boolean(one.location) === (hasAddress === 'true')))
        .filter((one) => !search || [one.name, one.code, one.location?.city, one.location?.stateName, one.location?.countryName].some((text) => text?.toLowerCase().includes(search)))
        .sort((a, b) => (query.get('sort') === 'name' ? a.name.localeCompare(b.name) : b.createdAt.localeCompare(a.createdAt)));
      const { items, meta } = pageOf(found, query);
      return ok(route, items, { ...meta, missingAddressCount: state.buildings.filter((one) => !one.location).length });
    }
    if (path === '/buildings/locations') return ok(route, tree(state));
    // The backend answers its own way today: no import route at all, and `export` read as a building ID.
    if (path === '/buildings/import' && options.buildingLists === 'missing') return fail(route, 404, 'BAD_REQUEST');
    if (path === '/buildings/export' && options.buildingLists === 'missing') return fail(route, 404, 'RESOURCE_NOT_FOUND');
    if (path === '/buildings/export') return ok(route, state.buildings.map((one): BuildingImportRow => ({ name: one.name, code: one.code, country: one.location?.country ?? '', state: one.location?.state ?? undefined, city: one.location?.city ?? '', street: one.location?.street ?? undefined, floors: one.floors.map((floor) => floor.name) })));
    if (path === '/buildings/import' && method === 'POST') {
      const { rows, dryRun } = body as { rows: BuildingImportRow[]; dryRun: boolean };
      const report: ImportReportRow[] = rows.map((row, index): ImportReportRow => {
        const known = row.code ? state.buildings.find((one) => one.code === row.code?.toUpperCase()) : undefined;
        const stateKey = Object.keys(places).find((key) => key.startsWith(`${row.country}-`) && (places[key]!.state === row.state || places[key]!.stateName.toLowerCase() === row.state?.toLowerCase()));
        if (!countryNames[row.country]) return { row: index + 1, name: row.name, status: 'skipped', reason: `There’s no country called ${row.country}.` };
        if (!stateKey) return { row: index + 1, name: row.name, status: 'skipped', reason: `no ${row.country === 'GH' ? 'region' : 'state'}. ${countryNames[row.country]} needs a ${row.country === 'GH' ? 'region, like Ashanti' : 'state'}.` };
        if (known) {
          const adds = row.floors.filter((floor) => !known.floors.some((one) => one.name.toLowerCase() === floor.toLowerCase() || floorCode(one.name) === floor));
          if (!dryRun) known.floors.push(...floorsNamed(adds, 900 + index).map((one, k) => ({ ...one, _id: id('6519', state.made * 10 + k + 1) })));
          return { row: index + 1, name: known.name, status: 'update', changes: adds.length ? [{ field: 'floors', from: known.floors.map((one) => one.name).join(', '), to: [...known.floors.map((one) => one.name), ...(dryRun ? adds : [])].join(', ') }] : [] };
        }
        if (!dryRun) {
          state.made += 1;
          const made = building(500 + state.made, row.name, row.code?.toUpperCase() || `${slug(row.name).slice(0, 3).toUpperCase()}-0${state.made}`, stateKey, row.city, ['G']);
          made.floors = floorsNamed(row.floors, 500 + state.made);
          state.buildings.push(made);
        }
        return { row: index + 1, name: row.name, status: 'new' };
      });
      const summary = { new: report.filter((one) => one.status === 'new').length, update: report.filter((one) => one.status === 'update').length, skipped: report.filter((one) => one.status === 'skipped').length };
      return ok(route, { rows: report, summary } satisfies ImportReport);
    }
    if (path === '/buildings' && method === 'POST') {
      const input = body as unknown as CreateBuildingBody;
      if (state.buildings.some((one) => one.name.toLowerCase() === input.name.trim().toLowerCase())) return fail(route, 409, 'BUILDING_NAME_TAKEN');
      if (input.code && state.buildings.some((one) => one.code === input.code)) return fail(route, 409, 'BUILDING_CODE_TAKEN');
      const location = locationOf(input.location, input.timeZone);
      if (location === 'invalid') return fail(route, 422, 'BUILDING_LOCATION_INVALID');
      state.made += 1;
      const made: Building = {
        _id: id('6501', state.made),
        tenant: northwind.tenantId,
        name: input.name.trim(),
        code: input.code ?? `${(input.name.match(/\b[a-z0-9]/gi) ?? ['B']).slice(0, 3).join('').toUpperCase()}-01`,
        description: input.description ?? null,
        location,
        timeZone: input.timeZone,
        floors: input.floors.map((floor, index) => ({ _id: id('6511', state.made * 100 + index), name: floor.name })),
        resourceCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      state.buildings.push(made);
      return ok(route, made);
    }
    const oneBuilding = /^\/buildings\/([^/]+)$/.exec(path);
    if (oneBuilding) {
      const found = state.buildings.find((one) => one._id === oneBuilding[1]);
      if (!found) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      if (method === 'GET') return ok(route, found);
      if (method === 'DELETE') {
        if (found.resourceCount) return fail(route, 409, 'BUILDING_NOT_EMPTY', { resourceCount: found.resourceCount });
        state.buildings = state.buildings.filter((one) => one !== found);
        return ok(route, null);
      }
      const input = body as { name?: string; code?: string; description?: string; location?: Parameters<typeof locationOf>[0]; timeZone?: string; floors?: { _id?: string; name: string }[] };
      if (input.name && state.buildings.some((one) => one !== found && one.name.toLowerCase() === input.name!.trim().toLowerCase())) return fail(route, 409, 'BUILDING_NAME_TAKEN');
      if (input.code && state.buildings.some((one) => one !== found && one.code === input.code)) return fail(route, 409, 'BUILDING_CODE_TAKEN');
      if (input.floors) {
        const kept = new Set(input.floors.map((floor) => floor._id).filter(Boolean));
        if (state.resources.some((one) => one.building === found._id && !kept.has(one.floor))) return fail(route, 409, 'FLOOR_IN_USE');
      }
      if (input.location) {
        const location = locationOf(input.location, input.timeZone ?? found.timeZone ?? undefined);
        if (location === 'invalid') return fail(route, 422, 'BUILDING_LOCATION_INVALID');
        found.location = location;
      }
      if (input.name) found.name = input.name.trim();
      if (input.code) found.code = input.code;
      if (input.description !== undefined) found.description = input.description || null;
      if (input.timeZone) found.timeZone = input.timeZone;
      if (input.floors) found.floors = input.floors.map((floor, index) => ({ _id: floor._id ?? id('6512', state.made * 100 + index + 1), name: floor.name }));
      found.updatedAt = new Date().toISOString();
      return ok(route, found);
    }
    // --- end buildings ---

    // --- resources ---
    if (path === '/resources' && method === 'GET') {
      const found = matchResources(state, query).sort((a, b) => a.name.localeCompare(b.name));
      const { items, meta } = pageOf(found.map((one) => shown(state, one)), query);
      return ok(route, items, meta);
    }
    if (path === '/resources/by-building') {
      const per = Number(query.get('perBuilding') ?? 3);
      const found = matchResources(state, query);
      const groups = [...state.buildings]
        .sort(placeOrder(state))
        .map((b) => ({ b, rows: found.filter((one) => one.building === b._id).sort((x, y) => x.name.localeCompare(y.name)) }))
        .filter((group) => group.rows.length)
        .map(({ b, rows }) => ({ building: { _id: b._id, name: b.name, code: b.code, location: b.location }, total: rows.length, resources: rows.slice(0, per).map((one) => shown(state, one)) }));
      const { items, meta } = pageOf(groups, query);
      return ok(route, items, meta);
    }
    if (path === '/resources/counts') {
      const ignoringKind = matchResources(state, query, 'category');
      const ids = csv(query.get('buildingIds'));
      const one = ids.length === 1 && !query.get('countries') && !query.get('states') ? state.buildings.find((b) => b._id === ids[0]) : undefined;
      const ignoringFloor = matchResources(state, query, 'floorIds');
      return ok(route, {
        total: matchResources(state, query).length,
        byCategory: { all: ignoringKind.length, meetingSpaces: ignoringKind.filter((r) => r.category === 'meeting_space').length, equipment: ignoringKind.filter((r) => r.category === 'equipment').length },
        ...(one ? { byFloor: one.floors.map((floor) => ({ floorId: floor._id, count: ignoringFloor.filter((r) => r.floor === floor._id).length })) } : {}),
      });
    }
    if (path === '/resources/export') {
      return ok(route, state.resources.map((one): ResourceImportRow => {
        const b = state.buildings.find((known) => known._id === one.building)!;
        return { name: one.name, category: one.category, building: b.name, floor: b.floors.find((floor) => floor._id === one.floor)?.name ?? '', capacity: one.capacity, features: one.features.map((fid) => state.features.find((f) => f._id === fid)?.name ?? '') };
      }));
    }
    if (path === '/resources/import' && method === 'POST') {
      const { rows, dryRun } = body as { rows: ResourceImportRow[]; dryRun: boolean };
      const report = rows.map((row, index): ImportReportRow => {
        const b = state.buildings.find((one) => one.name.toLowerCase() === row.building.toLowerCase() || one.code === row.building.toUpperCase());
        if (!b) return { row: index + 1, name: row.name, status: 'skipped', reason: `There’s no building called ${row.building}. Add it first, or fix the row.` };
        const floor = b.floors.find((one) => one.name.toLowerCase() === row.floor.toLowerCase() || floorCode(one.name) === row.floor);
        if (!floor) return { row: index + 1, name: row.name, status: 'skipped', reason: `${b.name} has no floor called ${row.floor}. Add the floor to the building, or fix the row.` };
        if (row.category === 'meeting_space' && !row.capacity) return { row: index + 1, name: row.name, status: 'skipped', reason: 'No capacity. Add how many people it seats.' };
        const known = state.resources.find((one) => one.building === b._id && one.name.toLowerCase() === row.name.toLowerCase());
        if (known) {
          const changes = known.capacity !== (row.capacity ?? null) ? [{ field: 'capacity', from: known.capacity, to: row.capacity ?? null }] : [];
          if (!dryRun) known.capacity = row.capacity ?? null;
          return { row: index + 1, name: known.name, status: 'update', changes };
        }
        if (!dryRun) {
          state.made += 1;
          const made: Stored = { _id: id('6531', state.made), category: row.category, name: row.name, type: null, building: b._id, floor: floor._id, section: null, capacity: row.capacity ?? null, features: (row.features ?? []).map((name) => state.features.find((f) => f.name.toLowerCase() === name.toLowerCase())?._id).filter((fid): fid is string => Boolean(fid)), description: null, adminNote: null, email: '', booking: booking(), createdAt: new Date().toISOString() };
          made.email = addressFor(state, made.name, b._id);
          state.resources.push(made);
        }
        return { row: index + 1, name: row.name, status: 'new' };
      });
      const summary = { new: report.filter((one) => one.status === 'new').length, update: report.filter((one) => one.status === 'update').length, skipped: report.filter((one) => one.status === 'skipped').length };
      return ok(route, { rows: report, summary } satisfies ImportReport);
    }
    if (path === '/resources' && method === 'POST') {
      const input = body as { category: Stored['category']; name: string; type?: string; location: { building: string; floor: string; section?: string }; capacity?: number; features?: string[]; description?: string; adminNote?: string };
      const b = state.buildings.find((one) => one._id === input.location.building);
      if (!b) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      if (!b.floors.some((one) => one._id === input.location.floor)) return fail(route, 422, 'FLOOR_NOT_FOUND');
      if (state.resources.some((one) => one.building === b._id && one.name.toLowerCase() === input.name.trim().toLowerCase())) return fail(route, 409, 'RESOURCE_NAME_TAKEN');
      if (input.category === 'meeting_space' && !input.capacity) return fail(route, 422, 'RESOURCE_CAPACITY_REQUIRED');
      state.made += 1;
      const made: Stored = {
        _id: id('6532', state.made),
        category: input.category,
        name: input.name.trim(),
        type: input.type ?? null,
        building: b._id,
        floor: input.location.floor,
        section: input.location.section ?? null,
        capacity: input.category === 'meeting_space' ? (input.capacity ?? null) : null,
        features: input.features ?? [],
        description: input.description ?? null,
        adminNote: input.adminNote ?? null,
        email: '',
        booking: booking({ access: state.settings.newResourceAccess }),
        createdAt: new Date().toISOString(),
      };
      made.email = addressFor(state, made.name, b._id);
      state.resources.push(made);
      return ok(route, shown(state, made));
    }
    const oneResource = /^\/resources\/([^/]+)(\/booking-rules|\/external-bookers)?$/.exec(path);
    if (oneResource) {
      const found = state.resources.find((one) => one._id === oneResource[1]);
      if (!found) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      const rest = oneResource[2];
      if (rest === '/booking-rules') {
        const rules = body as Omit<ResourceDetails['booking'], 'externalBookers'>;
        const order = ['30m', '1h', '4h', 'all_day'];
        if (rules.maxDuration && order.indexOf(rules.maxDuration) > order.indexOf(state.settings.limits.maxDuration)) return fail(route, 422, 'VALIDATION_ERROR');
        found.booking = { ...found.booking, ...rules };
        return ok(route, shown(state, found));
      }
      if (rest === '/external-bookers') {
        const values = (body as { values: string[] }).values;
        if (method === 'DELETE') {
          found.booking.externalBookers = found.booking.externalBookers.filter((one) => !values.includes(one.value));
          return ok(route, { removed: values });
        }
        const added: ExternalBooker[] = [];
        const invalid: string[] = [];
        for (const value of values) {
          if (/^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value)) added.push({ kind: 'person', value });
          else if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value)) added.push({ kind: 'domain', value });
          else invalid.push(value);
        }
        found.booking.externalBookers.push(...added);
        return ok(route, { added, invalid });
      }
      if (method === 'GET') return ok(route, shown(state, found));
      if (method === 'DELETE') {
        state.resources = state.resources.filter((one) => one !== found);
        return ok(route, null);
      }
      const input = body as { name?: string; type?: string; location?: { building: string; floor: string; section?: string }; capacity?: number; features?: string[]; description?: string; adminNote?: string };
      const target = input.location?.building ?? found.building;
      if (input.name && state.resources.some((one) => one !== found && one.building === target && one.name.toLowerCase() === input.name!.trim().toLowerCase())) return fail(route, 409, 'RESOURCE_NAME_TAKEN');
      if (input.location) {
        const b = state.buildings.find((one) => one._id === input.location!.building);
        if (!b?.floors.some((one) => one._id === input.location!.floor)) return fail(route, 422, 'FLOOR_NOT_FOUND');
        found.building = b._id;
        found.floor = input.location.floor;
        found.section = input.location.section || null;
      }
      if (input.name) found.name = input.name.trim();
      if (input.type !== undefined) found.type = input.type || null;
      if (input.capacity !== undefined) found.capacity = input.capacity;
      if (input.features) found.features = input.features;
      if (input.description !== undefined) found.description = input.description || null;
      if (input.adminNote !== undefined) found.adminNote = input.adminNote || null;
      return ok(route, shown(state, found));
    }
    // --- end resources ---

    // --- features and settings ---
    const usedBy = (fid: string) => state.resources.filter((one) => one.features.includes(fid)).length;
    if (path === '/resource-features' && method === 'GET') return ok(route, state.features.map((one) => ({ ...one, usedBy: usedBy(one._id) })));
    if (path === '/resource-features' && method === 'POST') {
      const input = body as { name: string; type: ResourceFeature['type'] };
      if (state.features.some((one) => one.name.toLowerCase() === input.name.toLowerCase())) return fail(route, 409, 'RESOURCE_FEATURE_NAME_TAKEN');
      state.made += 1;
      const made = { _id: id('6521', state.made), name: input.name, type: input.type };
      state.features.push(made);
      return ok(route, { ...made, usedBy: 0 });
    }
    const oneFeature = /^\/resource-features\/([^/]+)$/.exec(path);
    if (oneFeature) {
      const found = state.features.find((one) => one._id === oneFeature[1]);
      if (!found) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      if (method === 'DELETE') {
        state.features = state.features.filter((one) => one !== found);
        for (const one of state.resources) one.features = one.features.filter((fid) => fid !== found._id);
        return ok(route, null);
      }
      const input = body as { name?: string; type?: ResourceFeature['type'] };
      if (input.name && state.features.some((one) => one !== found && one.name.toLowerCase() === input.name!.toLowerCase())) return fail(route, 409, 'RESOURCE_FEATURE_NAME_TAKEN');
      Object.assign(found, input);
      return ok(route, { ...found, usedBy: usedBy(found._id) });
    }
    if (path === '/room-settings') {
      if (method === 'PATCH') state.settings = { ...state.settings, ...(body as Partial<RoomSettings>) };
      return ok(route, state.settings);
    }
    // --- end features and settings ---
    return fail(route, 404, 'NOT_FOUND');
  });
}
