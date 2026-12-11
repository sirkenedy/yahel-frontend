import type { Page, Route } from '@playwright/test';
import type { Building, BuildingLocations, BuildingTreeBuilding, CreateBuildingBody, ImportReport, ImportReportRow, ImportSkipReason, ResourceBooker, ResourceBookerInput, ResourceDetails, ResourceFeature, RoomSettings } from '../../packages/api-client/src/types';
import { groups, northwind } from './admin-console-fixtures';
import { requestId } from './api';

/**
 * Stands in for the backend's Buildings and resources routes (`/v1/admin/buildings`, `resources`, `resource-features`,
 * `room-settings`) and the public platform config, as the backend at 229ad86 answers them: every answer is checked
 * against the API description in `e2e/resources-contract.spec.ts`. The uploads read the multipart CSV with the
 * backend's columns and answer with its reason codes; the template and the export stream CSV. Two organisations: the
 * board's two buildings, and the thirty-building bank, which also has equipment in no building (the grouped list's Others).
 */
export type ResourcesDataset = 'board' | 'bank' | 'empty';

export interface ResourcesOptions {
  /** Which organisation: the board's (Lagos HQ and Abuja hub), the thirty-building bank, or none yet. */
  resources?: ResourcesDataset;
  /** Abuja hub has no address, as board 27 draws it. */
  resourcesMissingAddress?: boolean;
}

/** Yahel's mail domains, as `GET /v1/reference/platform-config` answers. */
export const platformConfig = { emailDomain: 'yahel.example', resourceEmailDomain: 'resource.yahel.example' } as const;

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

type StoredFeature = Omit<ResourceFeature, 'usedBy'>;
const feature = (_id: string, name: string, type: ResourceFeature['type']): StoredFeature => ({ _id, tenant: northwind.tenantId, name, type, createdAt: at, updatedAt: at });
const starterFeatures = (): StoredFeature[] => [
  feature(featureIds.screen, 'TV screen', 'other'),
  feature(featureIds.meet, 'Yahel Meet kit', 'video_conferencing'),
  feature(featureIds.wb, 'Whiteboard', 'other'),
  feature(featureIds.phone, 'Conference phone', 'telephony'),
  feature(featureIds.access, 'Step-free access', 'other'),
];

/** The bank's other 21 features (design page 4): 26 in all, 7 video conferencing, 4 telephony and 15 other, 16 on no resource. */
const bankExtras: [string, ResourceFeature['type']][] = [
  ['Video bar (4K)', 'video_conferencing'], ['Dual screens', 'video_conferencing'], ['Ceiling camera', 'video_conferencing'], ['Wireless screen sharing', 'video_conferencing'], ['Projector', 'video_conferencing'], ['Recording allowed', 'video_conferencing'],
  ['Ceiling microphones', 'telephony'], ['Speakerphone', 'telephony'], ['Hearing loop', 'telephony'],
  ['Flip chart', 'other'], ['Air conditioning', 'other'], ['Generator backup', 'other'], ['Power at every seat', 'other'], ['Standing desk', 'other'], ['Privacy blinds', 'other'], ['Lockable door', 'other'], ['Natural light', 'other'], ['Kitchenette nearby', 'other'], ['Prayer room nearby', 'other'], ['Parents’ room nearby', 'other'], ['Wheelchair space at table', 'other'],
];
const bankFeatureId = (name: string) => id('6520', 6 + bankExtras.findIndex(([one]) => one === name));
const bankFeatures = (): StoredFeature[] => [...starterFeatures(), ...bankExtras.map(([name, type]) => feature(bankFeatureId(name), name, type))];

/** A resource as the mock keeps it: ids for the building, floor, features and booker groups, as the backend stores them. Equipment may have no building or floor. */
interface Stored {
  _id: string;
  category: ResourceDetails['category'];
  name: string;
  type: string | null;
  building: string | null;
  floor: string | null;
  section: string | null;
  capacity: number | null;
  features: string[];
  description: string | null;
  adminNote: string | null;
  email: string;
  booking: { bookers: ResourceBookerInput[]; maxDuration: ResourceDetails['booking']['maxDuration'] };
  createdAt: string;
}

const everyone: ResourceBookerInput[] = [{ type: 'organisation' }];
const booking = (patch: Partial<Stored['booking']> = {}): Stored['booking'] => ({ bookers: everyone, maxDuration: null, ...patch });

export const boardIds = { hq: id('6500', 1), abuja: id('6500', 2), lagoon: id('6530', 1), harmattan: id('6530', 2), booth: id('6530', 3), boardroom: id('6530', 4), projector: id('6530', 5) } as const;

function boardData(missingAddress: boolean) {
  const hq = building(1, 'Lagos HQ', 'LOS-HQ', 'NG-LA', 'Lekki', ['G', '1', '2'], { street: '12 Admiralty Way', area: 'Lekki Phase 1', postalCode: '106104', pin: { lat: 6.4474, lng: 3.4723 } });
  hq.description = 'Head office';
  const abuja = building(2, 'Abuja hub', 'ABV-01', 'NG-FC', 'Abuja', ['G', '1']);
  if (missingAddress) abuja.location = null;
  const floor = (b: Building, name: string) => b.floors.find((one) => one.name === name)!._id;
  const resources: Stored[] = [
    { _id: boardIds.lagoon, category: 'meeting_space', name: 'Lagoon', type: 'Meeting room', building: hq._id, floor: floor(hq, 'Floor 2'), section: 'East wing', capacity: 8, features: [featureIds.screen, featureIds.meet, featureIds.wb], description: 'Glass room next to the kitchen, one table for 8.', adminNote: 'Screen remote is in the drawer.', email: '', booking: booking({ bookers: [{ type: 'organisation' }, { type: 'domain', domain: 'mabi.example' }, { type: 'person', email: 'tolu.ade@mail.example' }] }), createdAt: at },
    { _id: boardIds.harmattan, category: 'meeting_space', name: 'Harmattan', type: 'Meeting room', building: hq._id, floor: floor(hq, 'Floor 1'), section: null, capacity: 4, features: [featureIds.wb], description: 'Small room for quick catch-ups.', adminNote: null, email: '', booking: booking(), createdAt: at },
    { _id: boardIds.booth, category: 'meeting_space', name: 'Focus booth 1', type: 'Phone booth', building: hq._id, floor: floor(hq, 'Ground floor'), section: null, capacity: 1, features: [featureIds.phone], description: 'For calls. Book up to an hour.', adminNote: null, email: '', booking: booking({ maxDuration: '1h' }), createdAt: at },
    { _id: boardIds.boardroom, category: 'meeting_space', name: 'Boardroom', type: 'Boardroom', building: abuja._id, floor: floor(abuja, 'Floor 1'), section: null, capacity: 14, features: [featureIds.screen, featureIds.meet, featureIds.phone, featureIds.access], description: 'Big table, good for client visits.', adminNote: null, email: '', booking: booking({ bookers: [{ type: 'group', group: groups[1]!._id }] }), createdAt: at },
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

export const bankIds = { marina: id('6500', 101), transAmadi: id('6500', 114), osu: id('6500', 128), van: id('6533', 1), drone: id('6533', 2) } as const;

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
        features: isKit ? [] : [...featureSets[(i + j) % featureSets.length]!, ...((i + j) % 7 ? [bankFeatureId('Air conditioning')] : []), ...(j % 7 === 2 ? [bankFeatureId('Ceiling microphones'), bankFeatureId('Flip chart'), bankFeatureId('Hearing loop')] : []), ...(j % 7 === 3 ? [bankFeatureId('Wireless screen sharing')] : [])],
        description: null,
        adminNote: null,
        email: '',
        booking: booking(),
        createdAt: at,
      });
    }
  });
  // Equipment kept in no building: the grouped list's Others.
  for (const [n, name, type] of [[1, 'Delivery van', 'Car'], [2, 'Survey drone', 'Camera'], [3, 'Pool bike', 'Bike'], [4, 'Spare laptop', 'Laptop']] as const) {
    // The drone is bookable by no one yet: an empty bookers list.
    resources.push({ _id: id('6533', n), category: 'equipment', name, type, building: null, floor: null, section: null, capacity: null, features: [], description: null, adminNote: null, email: '', booking: booking(n === 2 ? { bookers: [] } : {}), createdAt: at });
  }
  return { buildings, resources };
}

/** Room settings as the mock keeps them: the rooms that never release by id. */
interface StoredSettings {
  release: Omit<RoomSettings['release'], 'neverRelease'> & { neverRelease: string[] };
  limits: RoomSettings['limits'];
  newResourceAccess: RoomSettings['newResourceAccess'];
}

interface State {
  buildings: Building[];
  resources: Stored[];
  features: StoredFeature[];
  settings: StoredSettings;
  made: number;
  /** The organisation's verified domains: a test adds one to verify a partner's domain while the page is open. */
  ownDomains: string[];
  /** Groups deleted while the page is open: a test adds one. */
  goneGroups: string[];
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
      features: options.resources === 'bank' ? bankFeatures() : starterFeatures(),
      settings: { release: { enabled: true, noCheckInAfterMinutes: 10, noCheckIn: true, releaseDeclinedRecurring: true, emailOrganiser: true, neverRelease: [] }, limits: { maxDuration: '4h', horizon: '6m' }, newResourceAccess: 'everyone' },
      made: 0,
      ownDomains: [northwind.domain],
      goneGroups: [],
    };
    for (const one of state.resources) one.email = addressFor(state, one.name, one.building);
    states.set(page, state);
  }
  return state;
}

/** `{room}.{building ID}.{org slug}@{resource domain}`, or `{room}.{org slug}@…` without a building, with `-2` and up when taken. */
function addressFor(state: State, name: string, buildingId: string | null) {
  const code = state.buildings.find((one) => one._id === buildingId)?.code.toLowerCase();
  const room = slug(name) || 'room';
  const tail = [code, northwind.slug].filter(Boolean).map((part) => `.${part}`).join('');
  let candidate = `${room}${tail}@${platformConfig.resourceEmailDomain}`;
  for (let n = 2; state.resources.some((one) => one.email === candidate); n += 1) candidate = `${room}-${n}${tail}@${platformConfig.resourceEmailDomain}`;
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

/** A building as a resource names it. */
const buildingRef = (b: Building) => ({ _id: b._id, name: b.name, code: b.code, location: b.location });

const knownGroup = (state: State, groupId: string | undefined) => (state.goneGroups.includes(groupId ?? '') ? undefined : groups.find((known) => known._id === groupId));

/** The bookers as the server answers: a group named, and a group that no longer exists left out. */
const bookersShown = (state: State, bookers: readonly ResourceBookerInput[]): ResourceBooker[] =>
  bookers.flatMap((one): ResourceBooker[] => {
    if (one.type === 'person') return [{ type: 'person', email: one.email }];
    if (one.type === 'domain') return [{ type: 'domain', domain: one.domain }];
    if (one.type === 'organisation') return [{ type: 'organisation' }];
    const group = knownGroup(state, one.group);
    return group ? [{ type: 'group', group: { _id: group._id, name: group.name, email: group.email } }] : [];
  });

function shown(state: State, stored: Stored): ResourceDetails {
  const b = state.buildings.find((one) => one._id === stored.building) ?? null;
  const floor = b?.floors.find((one) => one._id === stored.floor) ?? null;
  const calendarName = [b?.name, floor ? floorCode(floor.name) : null, stored.section, stored.name].filter(Boolean).join('-') + (stored.capacity ? ` (${stored.capacity})` : '');
  return {
    _id: stored._id,
    tenant: northwind.tenantId,
    category: stored.category,
    name: stored.name,
    type: stored.type,
    location: { building: b ? buildingRef(b) : null, floor, section: stored.section },
    capacity: stored.capacity,
    features: stored.features.map((fid) => state.features.find((one) => one._id === fid)).filter((one): one is StoredFeature => Boolean(one)).map(({ _id, name, type }) => ({ _id, name, type })),
    description: stored.description,
    adminNote: stored.adminNote,
    calendarName,
    email: stored.email,
    booking: { bookers: bookersShown(state, stored.booking.bookers), maxDuration: stored.booking.maxDuration },
    createdAt: stored.createdAt,
    updatedAt: stored.createdAt,
  };
}

/** The room settings as the server answers: the rooms that never release named, with their building. */
function settingsShown(state: State): RoomSettings {
  const neverRelease = state.settings.release.neverRelease.flatMap((rid) => {
    const room = state.resources.find((one) => one._id === rid);
    const b = room ? state.buildings.find((one) => one._id === room.building) : undefined;
    return room ? [{ _id: room._id, name: room.name, building: b ? { _id: b._id, name: b.name } : null }] : [];
  });
  return { _id: id('6540', 1), tenant: northwind.tenantId, ...state.settings, release: { ...state.settings.release, neverRelease }, createdAt: at, updatedAt: at };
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
function inPlaces(b: Building | null, query: URLSearchParams) {
  const countries = csv(query.get('countries'));
  const statePairs = csv(query.get('states'));
  const ids = csv(query.get('buildingIds'));
  if (!countries.length && !statePairs.length && !ids.length) return true;
  if (!b) return false;
  return ids.includes(b._id) || (b.location !== null && (countries.includes(b.location.country) || statePairs.includes(`${b.location.country}-${b.location.state}`)));
}

function matchResources(state: State, query: URLSearchParams, drop: 'category' | 'floorIds' | null = null) {
  const search = query.get('search')?.trim().toLowerCase();
  const category = drop === 'category' ? null : query.get('category');
  const floors = drop === 'floorIds' ? [] : csv(query.get('floorIds'));
  const features = csv(query.get('featureIds'));
  const hasBuilding = query.get('hasBuilding');
  return state.resources.filter((one) => {
    const b = state.buildings.find((known) => known._id === one.building) ?? null;
    const names = one.features.map((fid) => state.features.find((f) => f._id === fid)?.name ?? '');
    return (
      inPlaces(b, query) &&
      (hasBuilding === null || (b !== null) === (hasBuilding === 'true')) &&
      (!category || one.category === category) &&
      (!floors.length || (one.floor !== null && floors.includes(one.floor))) &&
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
  return { buildingCount: state.buildings.length, resourceCount: state.buildings.reduce((sum, one) => sum + one.resourceCount, 0), countries, withoutAddress: homeless };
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

// --- CSV, as the backend reads and writes it ---
const BOM = '﻿';
/** "Building ID", "building_id" and "Building ID [Required]" are the same column. */
const headerKey = (header: string) => header.replace(/\[[^\]]*\]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const cellOut = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
const csvText = (rows: readonly (readonly string[])[]) => BOM + rows.map((row) => `${row.map(cellOut).join(',')}\r\n`).join('');

/** Rows of cells, with quoted cells; each record keeps the line it starts on (the heading is line 1). */
/** The records, and the line of a quote that never closes (the backend's `csvErrors`). */
function parseCsv(input: string): { records: { line: number; cells: string[] }[]; brokenAt: number | null } {
  const text = input.startsWith(BOM) ? input.slice(1) : input;
  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  const end = () => {
    cells.push(cell);
    if (!(cells.length === 1 && cells[0] === '')) records.push({ line: start, cells });
    cells = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else {
        if (char === '\n') line += 1;
        cell += char;
      }
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      cells.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      end();
      line += 1;
      start = line;
    } else cell += char;
  }
  if (quoted) return { records, brokenAt: start };
  if (cell || cells.length) end();
  return { records, brokenAt: null };
}

interface Column {
  field: string;
  header: string;
  required?: boolean;
  list?: boolean;
}

const resourceColumns: Column[] = [
  { field: 'id', header: 'Resource ID' },
  { field: 'name', header: 'Name', required: true },
  { field: 'building', header: 'Building ID' },
  { field: 'kind', header: 'Kind', required: true },
  { field: 'type', header: 'Type' },
  { field: 'floor', header: 'Floor' },
  { field: 'section', header: 'Section' },
  { field: 'capacity', header: 'Capacity' },
  { field: 'description', header: 'Description' },
  { field: 'adminNote', header: 'Note for admins' },
  { field: 'features', header: 'Features', list: true },
];
const buildingColumns: Column[] = [
  { field: 'code', header: 'Building ID' },
  { field: 'name', header: 'Name', required: true },
  { field: 'floors', header: 'Floors', list: true },
  { field: 'description', header: 'Description' },
  { field: 'street', header: 'Street' },
  { field: 'area', header: 'Area' },
  { field: 'city', header: 'City' },
  { field: 'state', header: 'State' },
  { field: 'country', header: 'Country', required: true },
  { field: 'postalCode', header: 'Postal code' },
  { field: 'coordinates', header: 'Coordinates' },
  { field: 'timeZone', header: 'Time zone' },
];

const headingOf = (columns: readonly Column[]) => columns.map((one) => (one.required ? `${one.header} [Required]` : one.header));
const listCell = (cell: string) => cell.split(',').map((one) => one.trim()).filter(Boolean);

type Values = Record<string, string | string[] | undefined>;
type Read = { ok: true; rows: { line: number; values: Values }[] } | { ok: false; status: number; meta: Record<string, unknown> };

/** The files the tests chose, by name, for a request whose body the browser didn't hand over. */
const chosenFiles = new Map<string, string>();

/**
 * A CSV file for `setInputFiles`, remembered by name. WebKit doesn't give Playwright the bytes of a file inside a
 * multipart body (the part arrives with its name and no content), so the mock falls back to what the test chose.
 */
export function csvUpload(name: string, text: string) {
  chosenFiles.set(name, text);
  return { name, mimeType: 'text/csv', buffer: Buffer.from(text) };
}

/**
 * The uploaded file's text from a multipart body: the part named `file`. On WebKit only, a part that came without its
 * bytes is read from the chosen file of that name; every other browser must send the bytes, or the upload tests fail.
 */
function uploadedText(body: Buffer | null, contentType: string, webkit: boolean): string | null {
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType);
  if (!body || !boundary) return null;
  const text = body.toString('utf8');
  const marker = `--${boundary[1] ?? boundary[2]}`;
  const part = text.split(marker).find((one) => /name="file"/.test(one));
  if (!part) return null;
  const at = part.indexOf('\r\n\r\n');
  const content = part.slice(at + 4).replace(/\r\n$/, '');
  const filename = /filename="([^"]*)"/.exec(part)?.[1];
  return content.length || !webkit || !filename || !chosenFiles.has(filename) ? content : chosenFiles.get(filename)!;
}

/** Reads an upload as the backend does, or refuses the whole file: too big, not readable as CSV, a required column missing, too many rows. */
function readUpload(text: string | null, columns: readonly Column[]): Read {
  if (text === null) return { ok: false, status: 422, meta: {} };
  if (Buffer.byteLength(text) > 1024 * 1024) return { ok: false, status: 413, meta: {} };
  const parsed = parseCsv(text);
  if (parsed.brokenAt !== null) return { ok: false, status: 422, meta: { csvErrors: [{ line: parsed.brokenAt, message: 'Unclosed quote' }] } };
  const [heading, ...records] = parsed.records;
  const at = (heading?.cells ?? []).map((cell) => columns.find((one) => headerKey(one.header) === headerKey(cell)) ?? null);
  const missing = columns.filter((one) => one.required && !at.some((found) => found === one)).map((one) => one.header);
  if (missing.length) return { ok: false, status: 422, meta: { missingHeaders: missing } };
  if (records.length > 500) return { ok: false, status: 422, meta: { maxRows: 500, rows: records.length } };
  return {
    ok: true,
    rows: records.map((record) => {
      const values: Values = {};
      at.forEach((column, index) => {
        const cell = (record.cells[index] ?? '').trim();
        if (column && cell) values[column.field] = column.list ? listCell(cell) : cell;
      });
      return { line: record.line, values };
    }),
  };
}

const text = (value: Values[string]) => (typeof value === 'string' ? value : undefined);
const lower = (value: string) => value.trim().toLowerCase();
const skip = (line: number, key: string, reason: ImportSkipReason, context?: Record<string, string>): ImportReportRow => ({ row: line, status: 'skipped', key, id: null, reason, ...(context ? { context } : {}) });
const summaryOf = (rows: readonly ImportReportRow[]) => ({
  created: rows.filter((one) => one.status === 'created').length,
  updated: rows.filter((one) => one.status === 'updated').length,
  unchanged: rows.filter((one) => one.status === 'unchanged').length,
  skipped: rows.filter((one) => one.status === 'skipped').length,
});
const csvAnswer = (route: Route, name: string, body: string) => route.fulfill({ status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' }, body });
const today = () => new Date().toISOString().slice(0, 10);

/** One resources upload, row by row, as the backend's `classifyResourceRow`; applied unless it is a dry run. */
function importResources(state: State, rows: { line: number; values: Values }[], dryRun: boolean): ImportReport {
  const seen = new Set<string>();
  const report = rows.map(({ line, values }): ImportReportRow => {
    const name = text(values.name);
    const code = text(values.building);
    const keyOf = values.id ? `id:${text(values.id)}` : name ? `new:${lower(code ?? '')}|${lower(name)}` : null;
    const current = values.id ? state.resources.find((one) => one._id === values.id) : undefined;
    const label = name || current?.name ? `${code ?? '—'} / ${name ?? current?.name}` : 'new row';
    if (keyOf && seen.has(keyOf)) return skip(line, label, 'duplicate_in_file');
    if (keyOf) seen.add(keyOf);
    if (values.id && !current) return skip(line, label, 'unknown_resource', { id: text(values.id)! });
    if (!current && !name) return skip(line, label, 'missing_field', { field: 'name' });
    if (!current && !values.kind) return skip(line, label, 'missing_field', { field: 'kind' });
    const kindText = text(values.kind);
    const kind = kindText ? lower(kindText).replace(/[\s-]+/g, '_') : undefined;
    if (kind && kind !== 'meeting_space' && kind !== 'equipment') return skip(line, label, 'invalid_value', { field: 'kind', value: kindText! });
    const category = (kind ?? current!.category) as Stored['category'];
    const b = code ? state.buildings.find((one) => one.code === code.toUpperCase()) : undefined;
    if (code && !b) return skip(line, label, 'unknown_building', { building: code });
    const buildingId = b ? b._id : code === undefined ? (current?.building ?? null) : null;
    const building = state.buildings.find((one) => one._id === buildingId) ?? null;
    let floorId = buildingId === (current?.building ?? null) ? (current?.floor ?? null) : null;
    const floorName = text(values.floor);
    if (floorName) {
      const floor = building?.floors.find((one) => lower(one.name) === lower(floorName));
      if (!floor) return skip(line, label, 'unknown_floor', { building: building?.name ?? '', floor: floorName });
      floorId = floor._id;
    }
    let capacity = current?.capacity ?? null;
    if (values.capacity !== undefined) {
      const parsed = Number(values.capacity);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 9999) return skip(line, label, 'invalid_value', { field: 'capacity', value: text(values.capacity)! });
      capacity = parsed;
    }
    if (category === 'meeting_space' && (!buildingId || !floorId)) return skip(line, label, 'location_required');
    if (category === 'meeting_space' && !capacity) return skip(line, label, 'capacity_required');
    let features = current?.features ?? [];
    if (Array.isArray(values.features)) {
      const missing = values.features.find((one) => !state.features.some((known) => lower(known.name) === lower(one)));
      if (missing) return skip(line, label, 'unknown_feature', { feature: missing });
      features = values.features.map((one) => state.features.find((known) => lower(known.name) === lower(one))!._id);
    }
    const finalName = name?.trim() ?? current!.name;
    if (state.resources.some((one) => one !== current && one.building === buildingId && lower(one.name) === lower(finalName))) return skip(line, label, 'name_taken', { building: building?.name ?? '', name: finalName });
    const key = `${building?.code ?? '—'} / ${finalName}`;
    const next = { name: finalName, category, type: text(values.type) ?? current?.type ?? null, building: buildingId, floor: floorId, section: text(values.section) ?? current?.section ?? null, capacity, description: text(values.description) ?? current?.description ?? null, adminNote: text(values.adminNote) ?? current?.adminNote ?? null };
    if (!current) {
      if (dryRun) return { row: line, status: 'created', key, id: null };
      state.made += 1;
      const made: Stored = { _id: id('6531', state.made), ...next, features, email: '', booking: booking({ bookers: state.settings.newResourceAccess === 'everyone' ? everyone : [] }), createdAt: new Date().toISOString() };
      made.email = addressFor(state, made.name, made.building);
      state.resources.push(made);
      return { row: line, status: 'created', key, id: made._id };
    }
    const fields = { name: 'name', category: 'category', type: 'type', building: 'buildingId', floor: 'floorId', section: 'section', capacity: 'capacity', description: 'description', adminNote: 'adminNote' } as const;
    const changes: { field: string; from: string | number | null; to: string | number | null }[] = (Object.keys(fields) as (keyof typeof fields)[]).filter((field) => next[field] !== current[field]).map((field) => ({ field: fields[field], from: current[field], to: next[field] }));
    if ([...features].sort().join() !== [...current.features].sort().join()) changes.push({ field: 'features', from: current.features.length, to: features.length });
    if (!changes.length) return { row: line, status: 'unchanged', key, id: current._id };
    if (!dryRun) Object.assign(current, next, { features });
    return { row: line, status: 'updated', key, id: current._id, changes };
  });
  return { dryRun, summary: summaryOf(report), rows: report };
}

/** One buildings upload, as the backend's `classifyBuildingRow`: rows whose Building ID is in use update that building and only add floors. */
function importBuildings(state: State, rows: { line: number; values: Values }[], dryRun: boolean): ImportReport {
  const report = rows.map(({ line, values }, index): ImportReportRow => {
    const code = text(values.code)?.toUpperCase();
    const current = code ? state.buildings.find((one) => one.code === code) : undefined;
    const label = code ?? text(values.name) ?? '';
    const floors = Array.isArray(values.floors) ? values.floors : [];
    if (!current) {
      for (const field of ['name', 'country', 'city'] as const) if (!values[field]) return skip(line, label, 'missing_field', { field });
      if (!floors.length) return skip(line, label, 'missing_field', { field: 'floors' });
    }
    const countryText = text(values.country);
    const country = countryText ? Object.keys(countryNames).find((iso) => iso === countryText.toUpperCase() || lower(countryNames[iso]!) === lower(countryText)) : current?.location?.country;
    if (!country) return skip(line, label, 'unknown_country', { country: countryText ?? '' });
    const stateText = text(values.state);
    const statesHere = Object.entries(places).filter(([, place]) => place.country === country);
    const stateKey = stateText ? statesHere.find(([, place]) => lower(place.state) === lower(stateText) || lower(place.stateName) === lower(stateText))?.[0] : statesHere.find(([, place]) => place.state === current?.location?.state)?.[0];
    if (stateText && !stateKey) return skip(line, label, 'unknown_state', { state: stateText, country: countryNames[country]! });
    if (statesHere.length && !stateKey) return skip(line, label, 'state_required', { country: countryNames[country]! });
    const zone = text(values.timeZone);
    if (zone && zone !== zones[country]) return skip(line, label, 'invalid_time_zone', { timeZone: zone });
    const name = text(values.name)?.trim() ?? current!.name;
    if (state.buildings.some((one) => one !== current && lower(one.name) === lower(name))) return skip(line, label, 'name_taken', { name });
    if (!current) {
      if (dryRun) return { row: line, status: 'created', key: code ?? name, id: null };
      state.made += 1;
      const made = building(500 + state.made, name, code ?? `${slug(name).slice(0, 3).toUpperCase()}-0${state.made}`, stateKey!, text(values.city)!, ['G']);
      made.floors = floorsNamed(floors, 500 + state.made);
      state.buildings.push(made);
      return { row: line, status: 'created', key: made.code, id: made._id };
    }
    const adds = floors.filter((floor) => !current.floors.some((one) => lower(one.name) === lower(floor)));
    if (!adds.length && name === current.name) return { row: line, status: 'unchanged', key: current.code, id: current._id };
    const changes = [...(name !== current.name ? [{ field: 'name', from: current.name, to: name }] : []), ...(adds.length ? [{ field: 'floors', from: current.floors.length, to: current.floors.length + adds.length }] : [])];
    if (!dryRun) {
      current.name = name;
      current.floors.push(...adds.map((floor, k) => ({ _id: id('6519', state.made * 100 + index * 10 + k + 1), name: floor })));
      state.made += 1;
    }
    return { row: line, status: 'updated', key: current.code, id: current._id, changes };
  });
  return { dryRun, summary: summaryOf(report), rows: report };
}

/** A stored resource as an upload row, in the template's columns. */
function resourceRow(state: State, one: Stored): string[] {
  const b = state.buildings.find((known) => known._id === one.building);
  return [one._id, one.name, b?.code ?? '', one.category, one.type ?? '', b?.floors.find((floor) => floor._id === one.floor)?.name ?? '', one.section ?? '', one.capacity === null ? '' : String(one.capacity), one.description ?? '', one.adminNote ?? '', one.features.map((fid) => state.features.find((f) => f._id === fid)?.name ?? '').join(',')];
}

const buildingRow = (b: Building): string[] => [b.code, b.name, b.floors.map((floor) => floor.name).join(','), b.description ?? '', b.location?.street ?? '', b.location?.area ?? '', b.location?.city ?? '', b.location?.stateName ?? '', b.location?.countryName ?? '', b.location?.postalCode ?? '', b.location?.pin ? `${b.location.pin.lat},${b.location.pin.lng}` : '', b.timeZone ?? ''];

/** Who can book, checked as the backend's `resolveBookers`: the organisation or groups (not both), known groups, real outside addresses and domains not the organisation's own. */
function bookersProblem(state: State, input: ResourceBookerInput[]): Record<string, unknown> | null {
  const hasOrganisation = input.some((one) => one.type === 'organisation');
  const groupIds = input.flatMap((one) => (one.type === 'group' && one.group ? [one.group] : []));
  if (hasOrganisation && groupIds.length) return {};
  const unknownGroups = groupIds.filter((gid) => !knownGroup(state, gid));
  if (unknownGroups.length) return { unknownGroups };
  const own = state.ownDomains;
  const invalidEntries = input.flatMap((one) => {
    if (one.type === 'person') {
      const email = (one.email ?? '').trim().toLowerCase();
      if (!/^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) return [{ value: email, reason: 'not_email' }];
      return own.includes(email.split('@')[1]!) ? [{ value: email, reason: 'own_domain' }] : [];
    }
    if (one.type === 'domain') {
      const domain = (one.domain ?? '').trim().toLowerCase();
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) return [{ value: domain, reason: 'not_domain' }];
      return own.includes(domain) ? [{ value: domain, reason: 'own_domain' }] : [];
    }
    return [];
  });
  return invalidEntries.length ? { invalidEntries } : null;
}

const durationOrder = ['30m', '1h', '4h', 'all_day'];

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
  await page.route('**/api/v1/reference/platform-config', (route) => (route.request().headers()['x-yahel-client'] === 'web' ? ok(route, platformConfig) : route.fallback()));
  const webkit = page.context().browser()?.browserType().name() === 'webkit';
  await page.route(/\/api\/v1\/admin\/(buildings|resources|resource-features|room-settings)(\/|$|\?)/, async (route) => {
    const request = route.request();
    if (request.headers()['x-yahel-client'] !== 'web') return route.fallback();
    if (!request.headers()['authorization']?.startsWith('Bearer ')) return fail(route, 401, 'SESSION_EXPIRED');
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1\/admin/, '');
    const method = request.method();
    const contentType = request.headers()['content-type'] ?? '';
    const upload = contentType.startsWith('multipart/form-data') ? uploadedText(request.postDataBuffer(), contentType, webkit) : null;
    const body = (method === 'GET' ? null : upload !== null ? { file: upload, dryRun: url.searchParams.get('dryRun') === 'true' } : (request.postDataJSON() ?? null)) as Record<string, unknown> | null;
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
    if (path === '/buildings/import/template') return csvAnswer(route, 'buildings-template.csv', csvText([headingOf(buildingColumns), ['PHC-01', 'Port Harcourt office', 'Ground floor,Floor 1', '', '24 Aba Road', '', 'Port Harcourt', 'Rivers', 'Nigeria', '', '', 'Africa/Lagos']]));
    if (path === '/buildings/export') return csvAnswer(route, `buildings-${today()}.csv`, csvText([buildingColumns.map((one) => one.header), ...state.buildings.filter((one) => inPlaces(one, query)).map(buildingRow)]));
    if (path === '/buildings/import' && method === 'POST') {
      const read = readUpload(upload, buildingColumns);
      if (!read.ok) return fail(route, read.status, read.status === 413 ? 'BAD_REQUEST' : 'VALIDATION_ERROR', read.meta);
      return ok(route, importBuildings(state, read.rows, query.get('dryRun') === 'true'));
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
        const dropped = found.floors.filter((floor) => !kept.has(floor._id)).map((floor) => ({ floorId: floor._id, name: floor.name, resourceCount: state.resources.filter((one) => one.floor === floor._id).length })).filter((floor) => floor.resourceCount);
        if (dropped.length) return fail(route, 409, 'FLOOR_IN_USE', { floors: dropped });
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
      const byName = (x: Stored, y: Stored) => x.name.localeCompare(y.name);
      const inBuildings = [...state.buildings]
        .sort(placeOrder(state))
        .map((b) => ({ building: buildingRef(b), rows: found.filter((one) => one.building === b._id).sort(byName) }));
      const others = { building: null, rows: found.filter((one) => one.building === null).sort(byName) };
      const groupsFound = [...inBuildings, others].filter((group) => group.rows.length).map(({ building, rows }) => ({ building, total: rows.length, resources: rows.slice(0, per).map((one) => shown(state, one)) }));
      const { items, meta } = pageOf(groupsFound, query);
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
        byFloor: one ? one.floors.map((floor) => ({ floorId: floor._id, count: ignoringFloor.filter((r) => r.floor === floor._id).length })).filter((floor) => floor.count) : null,
      });
    }
    if (path === '/resources/import/template') return csvAnswer(route, 'resources-template.csv', csvText([headingOf(resourceColumns), ['', 'Lagoon', 'LOS-HQ', 'meeting_space', 'Meeting room', 'Floor 2', 'East wing', '8', 'Glass room next to the kitchen', '', 'TV screen,Whiteboard']]));
    if (path === '/resources/export') return csvAnswer(route, `resources-${today()}.csv`, csvText([resourceColumns.map((one) => one.header), ...matchResources(state, query).map((one) => resourceRow(state, one))]));
    if (path === '/resources/import' && method === 'POST') {
      const read = readUpload(upload, resourceColumns);
      if (!read.ok) return fail(route, read.status, read.status === 413 ? 'BAD_REQUEST' : 'VALIDATION_ERROR', read.meta);
      return ok(route, importResources(state, read.rows, query.get('dryRun') === 'true'));
    }
    type Place = { building?: string | null; floor?: string | null; section?: string | null };
    /** Where a resource goes, as the backend's `resolveLocation`: a meeting space needs a building and a floor of it. */
    const placeOf = (category: Stored['category'], buildingId: string | null, floorId: string | null): { building: string | null; floor: string | null } | 'RESOURCE_LOCATION_REQUIRED' | 'RESOURCE_NOT_FOUND' | 'FLOOR_NOT_FOUND' => {
      if (!buildingId) return category === 'meeting_space' ? 'RESOURCE_LOCATION_REQUIRED' : floorId ? 'FLOOR_NOT_FOUND' : { building: null, floor: null };
      const b = state.buildings.find((one) => one._id === buildingId);
      if (!b) return 'RESOURCE_NOT_FOUND';
      if (!floorId) return category === 'meeting_space' ? 'RESOURCE_LOCATION_REQUIRED' : { building: b._id, floor: null };
      return b.floors.some((one) => one._id === floorId) ? { building: b._id, floor: floorId } : 'FLOOR_NOT_FOUND';
    };
    const refusal = { RESOURCE_LOCATION_REQUIRED: 422, RESOURCE_NOT_FOUND: 404, FLOOR_NOT_FOUND: 404 } as const;
    if (path === '/resources' && method === 'POST') {
      const input = body as { category: Stored['category']; name: string; type?: string; location?: Place; capacity?: number; features?: string[]; description?: string; adminNote?: string };
      const place = placeOf(input.category, input.location?.building ?? null, input.location?.floor ?? null);
      if (typeof place === 'string') return fail(route, refusal[place], place);
      if (state.resources.some((one) => one.building === place.building && one.name.toLowerCase() === input.name.trim().toLowerCase())) return fail(route, 409, 'RESOURCE_NAME_TAKEN');
      if (input.category === 'meeting_space' && !input.capacity) return fail(route, 422, 'RESOURCE_CAPACITY_REQUIRED');
      state.made += 1;
      const made: Stored = {
        _id: id('6532', state.made),
        category: input.category,
        name: input.name.trim(),
        type: input.type ?? null,
        ...place,
        section: input.location?.section ?? null,
        capacity: input.capacity ?? null,
        features: input.features ?? [],
        description: input.description ?? null,
        adminNote: input.adminNote ?? null,
        email: '',
        booking: booking({ bookers: state.settings.newResourceAccess === 'everyone' ? everyone : [] }),
        createdAt: new Date().toISOString(),
      };
      made.email = addressFor(state, made.name, made.building);
      state.resources.push(made);
      return ok(route, shown(state, made));
    }
    const oneResource = /^\/resources\/([^/]+)$/.exec(path);
    if (oneResource) {
      const found = state.resources.find((one) => one._id === oneResource[1]);
      if (!found) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      if (method === 'GET') return ok(route, shown(state, found));
      if (method === 'DELETE') {
        state.resources = state.resources.filter((one) => one !== found);
        state.settings.release.neverRelease = state.settings.release.neverRelease.filter((rid) => rid !== found._id);
        return ok(route, null);
      }
      const input = body as { name?: string; type?: string; category?: Stored['category']; location?: Place; capacity?: number | null; features?: string[]; description?: string; adminNote?: string; booking?: { bookers?: ResourceBookerInput[]; maxDuration?: Stored['booking']['maxDuration'] } };
      const category = input.category ?? found.category;
      const nextBuilding = input.location && 'building' in input.location ? (input.location.building ?? null) : found.building;
      const moving = nextBuilding !== found.building;
      const nextFloor = input.location && 'floor' in input.location ? (input.location.floor ?? null) : moving ? null : found.floor;
      const place = placeOf(category, nextBuilding, nextFloor);
      if (typeof place === 'string') return fail(route, refusal[place], place);
      if (category === 'meeting_space' && !(input.capacity === undefined ? found.capacity : input.capacity)) return fail(route, 422, 'RESOURCE_CAPACITY_REQUIRED');
      const name = input.name?.trim() ?? found.name;
      if (state.resources.some((one) => one !== found && one.building === place.building && one.name.toLowerCase() === name.toLowerCase())) return fail(route, 409, 'RESOURCE_NAME_TAKEN');
      if (input.booking?.bookers) {
        const problem = bookersProblem(state, input.booking.bookers);
        if (problem) return fail(route, 422, 'VALIDATION_ERROR', problem);
      }
      const limit = input.booking?.maxDuration;
      if (limit && durationOrder.indexOf(limit) > durationOrder.indexOf(state.settings.limits.maxDuration)) return fail(route, 422, 'VALIDATION_ERROR', { organisationMaxDuration: state.settings.limits.maxDuration });
      Object.assign(found, place, { category, name });
      if (input.location && 'section' in input.location) found.section = input.location.section || null;
      if (input.type !== undefined) found.type = input.type || null;
      if (input.capacity !== undefined) found.capacity = input.capacity;
      if (input.features) found.features = input.features;
      if (input.description !== undefined) found.description = input.description || null;
      if (input.adminNote !== undefined) found.adminNote = input.adminNote || null;
      if (input.booking?.bookers) found.booking.bookers = input.booking.bookers.map((one) => (one.type === 'person' ? { type: 'person', email: one.email!.trim().toLowerCase() } : one.type === 'domain' ? { type: 'domain', domain: one.domain!.trim().toLowerCase() } : one));
      if (input.booking && 'maxDuration' in input.booking) found.booking.maxDuration = input.booking.maxDuration ?? null;
      return ok(route, shown(state, found));
    }
    // --- end resources ---

    // --- features and settings ---
    const usedBy = (fid: string) => state.resources.filter((one) => one.features.includes(fid)).length;
    const featureShown = (one: StoredFeature): ResourceFeature => ({ ...one, usedBy: usedBy(one._id) });
    if (path === '/resource-features' && method === 'GET') {
      const sorted = [...state.features].sort((a, b) => (query.get('sort') === 'name' ? a.name.localeCompare(b.name) : b.createdAt.localeCompare(a.createdAt)) * (query.get('order') === 'DESC' && query.get('sort') === 'name' ? -1 : 1));
      const { items, meta } = pageOf(sorted.map(featureShown), new URLSearchParams({ limit: query.get('limit') ?? '50', page: query.get('page') ?? '1' }));
      return ok(route, items, meta);
    }
    if (path === '/resource-features' && method === 'POST') {
      const input = body as { name: string; type: ResourceFeature['type'] };
      if (state.features.some((one) => one.name.toLowerCase() === input.name.toLowerCase())) return fail(route, 409, 'RESOURCE_FEATURE_NAME_TAKEN');
      state.made += 1;
      const made = { ...feature(id('6521', state.made), input.name, input.type), createdAt: new Date().toISOString() };
      state.features.push(made);
      return ok(route, featureShown(made));
    }
    const oneFeature = /^\/resource-features\/([^/]+)$/.exec(path);
    if (oneFeature) {
      const found = state.features.find((one) => one._id === oneFeature[1]);
      if (!found) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      if (method === 'GET') return ok(route, featureShown(found));
      if (method === 'DELETE') {
        const removedFromResources = usedBy(found._id);
        state.features = state.features.filter((one) => one !== found);
        for (const one of state.resources) one.features = one.features.filter((fid) => fid !== found._id);
        return ok(route, { removedFromResources });
      }
      const input = body as { name?: string; type?: ResourceFeature['type'] };
      if (input.name && state.features.some((one) => one !== found && one.name.toLowerCase() === input.name!.toLowerCase())) return fail(route, 409, 'RESOURCE_FEATURE_NAME_TAKEN');
      Object.assign(found, input);
      return ok(route, featureShown(found));
    }
    if (path === '/room-settings') {
      if (method === 'PATCH') {
        const input = body as Partial<StoredSettings>;
        const unknownResources = (input.release?.neverRelease ?? []).filter((rid) => !state.resources.some((one) => one._id === rid && one.category === 'meeting_space'));
        if (unknownResources.length) return fail(route, 422, 'VALIDATION_ERROR', { unknownResources });
        state.settings = { ...state.settings, ...input };
      }
      return ok(route, settingsShown(state));
    }
    // --- end features and settings ---
    return fail(route, 404, 'NOT_FOUND');
  });
}
