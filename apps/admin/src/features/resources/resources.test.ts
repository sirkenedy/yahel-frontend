import { ApiError } from '@yahel/api-client';
import type { Building, BuildingLocations, ImportReportRow, Page, ResourceDetails, ResourceFeature, ResourceGroup, RoomSettings } from '@yahel/api-client';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { AdminSession } from '../../shared/admin-session';
import { accessOf, groupBooker, groupIdsOf, inputsOf, outsideOf, withInside, withOutside, withoutOutside, withoutRefused } from './bookers';
import { featuresShown, filterCounts } from './features-tab';
import { bookersRefusalOf, failureOf, fileRefusalOf, isGone, isLongerThanOrganisation, refusedEntries, resourcesLeft } from './failures';
import { filterOf, isFiltered, listQueryOf, oneBuildingOf, searchOf, validateRoomsSearch } from './filters';
import { resourcesMessages } from './messages';
import { bookingAddressOf, buildingCodeOf, calendarNameOf, cleanCode, floorCode, isCodeValid, nextFloorName, slugOf } from './naming';
import { idsOf, noPlaces, pickerRows, placeLine, placesLabel, placesOf, postalWordOf, stateWordOf, tickOf, timeZoneLabel } from './places';
import { allBuildingsQuery, featuresQuery, resourceGroupsQuery } from './queries';
import { readOutside } from './resource-dialogs';
import { createBodyOf, draftCalendarName, draftErrors, draftOf, emptyDraft, mostUsedOf, updateBodyOf } from './resource-form';
import { settingsChanges } from './room-settings-tab';
import { whatOf } from './upload-dialog';

const leaf = (id: string, name: string, code: string, city: string, resourceCount: number) => ({ _id: id, name, code, city, resourceCount });

/** Nigeria with Lagos (three buildings) and Rivers (one), Ghana with Greater Accra (two), and one building with no address. */
const tree: BuildingLocations = {
  buildingCount: 7,
  resourceCount: 70,
  countries: [
    {
      country: 'NG',
      countryName: 'Nigeria',
      buildingCount: 4,
      resourceCount: 50,
      states: [
        { state: 'LA', stateName: 'Lagos', buildingCount: 3, resourceCount: 40, buildings: [leaf('mar', 'Marina HQ', 'LOS-MAR', 'Lagos', 30), leaf('vi', 'Victoria Island', 'LOS-VI', 'Victoria Island', 6), leaf('lkk', 'Lekki Phase 1', 'LOS-LKK', 'Lekki', 4)] },
        { state: 'RI', stateName: 'Rivers', buildingCount: 1, resourceCount: 10, buildings: [leaf('tra', 'Trans Amadi', 'PHC-TRA', 'Port Harcourt', 10)] },
      ],
    },
    { country: 'GH', countryName: 'Ghana', buildingCount: 2, resourceCount: 14, states: [{ state: 'AA', stateName: 'Greater Accra', buildingCount: 2, resourceCount: 14, buildings: [leaf('osu', 'Osu', 'ACC-OSU', 'Accra', 6), leaf('apc', 'Airport City', 'ACC-APC', 'Accra', 8)] }] },
  ],
  withoutAddress: [leaf('abj', 'Abuja hub', 'ABV-01', '', 6)],
};
const words = { all: 'All buildings', allOf: (place: string) => `All of ${place}`, buildings: (count: number) => `${count} buildings` };

const building: Building = {
  _id: 'b-1',
  tenant: 't-1',
  name: 'Lagos HQ',
  code: 'LOS-HQ',
  description: null,
  location: { country: 'NG', countryName: 'Nigeria', state: 'LA', stateName: 'Lagos', city: 'Lekki', street: null, area: null, postalCode: null, pin: null },
  timeZone: 'Africa/Lagos',
  floors: [
    { _id: 'f-g', name: 'Ground floor' },
    { _id: 'f-2', name: 'Floor 2' },
  ],
  resourceCount: 2,
  createdAt: '2026-12-07T09:00:00.000Z',
  updatedAt: '2026-12-07T09:00:00.000Z',
};

describe('naming', () => {
  it('codes a floor as the server does: its number, G for a ground floor, else its name', () => {
    expect(['Floor 2', '2', 'Ground floor', 'G', 'ground', 'Mezzanine', 'Level 10'].map(floorCode)).toEqual(['2', '2', 'G', 'G', 'G', 'Mezzanine', '10']);
  });

  it('guesses the Calendar name from building, floor, section and name, then the capacity whenever it is set, as the server does', () => {
    expect(calendarNameOf({ building: 'Trans Amadi', floor: 'Floor 1', section: '', name: 'Bonny', capacity: 6 })).toBe('Trans Amadi-1-Bonny (6)');
    expect(calendarNameOf({ building: 'Lagos HQ', floor: 'Floor 2', section: 'East wing', name: ' Lagoon ', capacity: 8 })).toBe('Lagos HQ-2-East wing-Lagoon (8)');
    expect(calendarNameOf({ building: 'Lagos HQ', floor: 'Ground floor', section: '', name: 'Van', capacity: null })).toBe('Lagos HQ-G-Van');
    expect(calendarNameOf({ building: null, floor: null, section: '', name: 'Van', capacity: 4 })).toBe('Van (4)');
    expect(calendarNameOf({ building: null, floor: null, section: '', name: '', capacity: null })).toBe('Name');
  });

  it('guesses the booking address as the server makes it: room, building ID and organisation, at the platform’s resource domain', () => {
    expect(bookingAddressOf('Bonny Island', 'PHC-TRA', 'northwind', 'resource.yahel.example')).toBe('bonny-island.phc-tra.northwind@resource.yahel.example');
    expect(bookingAddressOf('Ẹ̀kọ́', 'LOS-HQ', 'northwind', 'Resource.Yahel.example')).toBe('eko.los-hq.northwind@resource.yahel.example');
    expect(bookingAddressOf('', 'LOS-HQ', 'northwind', 'resource.yahel.example')).toBe('room.los-hq.northwind@resource.yahel.example');
    expect(bookingAddressOf('Delivery van', null, 'northwind', 'resource.yahel.example')).toBe('delivery-van.northwind@resource.yahel.example');
    expect(bookingAddressOf('Lagoon', 'LOS-HQ', 'northwind', null)).toBe('lagoon.los-hq.northwind');
    expect(bookingAddressOf('Lagoon', 'LOS-HQ', null, 'resource.yahel.example')).toBeNull();
    expect(slugOf('  Café -- Room  ')).toBe('cafe-room');
  });

  it('cuts the room part so the part before the @ is at most 64 characters, without a trailing hyphen', () => {
    const address = bookingAddressOf(`${'a'.repeat(40)} ${'b'.repeat(40)}`, 'LOS-HQ', 'northwind-studio', 'resource.yahel.example')!;
    const local = address.split('@')[0]!;
    expect(local).toHaveLength(64);
    expect(local.endsWith('.los-hq.northwind-studio')).toBe(true);
    expect(bookingAddressOf('x'.repeat(10), null, 'n'.repeat(70), 'resource.yahel.example')).toBeNull();
    const edge = bookingAddressOf(`${'a'.repeat(39)}-b`, 'LOS-HQ', 'northwind-studio', null)!;
    expect(edge.startsWith('a'.repeat(39))).toBe(true);
    expect(edge).not.toContain('-.');
  });

  it('makes a building ID from initials or the first letters, and keeps a typed one to the allowed characters', () => {
    expect(buildingCodeOf('Port Harcourt office')).toBe('PHO-01');
    expect(buildingCodeOf('Kumasi')).toBe('KUM-01');
    expect(buildingCodeOf('  ')).toBe('');
    expect(cleanCode('phc 01/extra-long')).toBe('PHC01EXTRA-L');
    expect(isCodeValid('PHC-01')).toBe(true);
    expect(isCodeValid('-PHC')).toBe(false);
  });

  it('names the next floor: a ground floor first, then one above the highest number', () => {
    expect(nextFloorName([])).toBe('Ground floor');
    expect(nextFloorName(['Ground floor'])).toBe('Floor 1');
    expect(nextFloorName(['Ground floor', 'Floor 1', 'Mezzanine', 'Floor 2'])).toBe('Floor 3');
    expect(nextFloorName(['Basement', '4'])).toBe('Floor 5');
  });
});

describe('places', () => {
  it('sends a whole country or state as one place, one building as itself, and the rest one by one', () => {
    expect(placesOf(tree, new Set(['mar', 'vi', 'lkk', 'tra']))).toEqual({ countries: ['NG'], states: [], buildings: [] });
    expect(placesOf(tree, new Set(['mar', 'vi', 'lkk']))).toEqual({ countries: [], states: ['NG-LA'], buildings: [] });
    expect(placesOf(tree, new Set(['mar', 'vi', 'osu', 'abj']))).toEqual({ countries: [], states: [], buildings: ['mar', 'vi', 'osu', 'abj'] });
    expect(placesOf(tree, new Set(['tra']))).toEqual({ countries: [], states: [], buildings: ['tra'] });
    expect(placesOf(tree, new Set())).toEqual(noPlaces);
  });

  it('expands places back into buildings, and names the choice', () => {
    expect([...idsOf(tree, { countries: ['GH'], states: ['NG-RI'], buildings: ['abj'] })].sort()).toEqual(['abj', 'apc', 'osu', 'tra']);
    expect(placesLabel(tree, noPlaces, words)).toBe('All buildings');
    expect(placesLabel(tree, { countries: [], states: [], buildings: ['tra'] }, words)).toBe('Trans Amadi');
    expect(placesLabel(tree, { countries: ['GH'], states: [], buildings: [] }, words)).toBe('All of Ghana');
    expect(placesLabel(tree, { countries: [], states: ['NG-LA'], buildings: [] }, words)).toBe('All of Lagos');
    expect(placesLabel(tree, { countries: [], states: ['NG-LA'], buildings: ['osu'] }, words)).toBe('4 buildings');
  });

  it('ticks a group all, some or none', () => {
    const chosen = new Set(['mar']);
    expect([tickOf(['mar'], chosen), tickOf(['mar', 'vi'], chosen), tickOf(['vi'], chosen)]).toEqual(['all', 'some', 'none']);
  });

  it('shows the picker collapsed by country, opens what is asked, and opens every match while searching', () => {
    expect(pickerRows(tree, '', new Set(), 'No address yet').map((row) => row.label)).toEqual(['Nigeria', 'Ghana', 'No address yet']);
    expect(pickerRows(tree, '', new Set(['c:NG', 's:NG-RI']), 'No address yet').map((row) => [row.depth, row.label])).toEqual([
      [0, 'Nigeria'],
      [1, 'Lagos'],
      [1, 'Rivers'],
      [2, 'Trans Amadi'],
      [0, 'Ghana'],
      [0, 'No address yet'],
    ]);
    expect(pickerRows(tree, 'accra', new Set(), 'No address yet').map((row) => row.label)).toEqual(['Ghana', 'Greater Accra', 'Osu', 'Airport City']);
    expect(pickerRows(tree, 'rivers', new Set(), 'No address yet').map((row) => row.label)).toEqual(['Nigeria', 'Rivers', 'Trans Amadi']);
    expect(pickerRows(tree, 'zzz', new Set(), 'No address yet')).toEqual([]);
  });

  it('with one country, starts at its states', () => {
    const one = { ...tree, countries: [tree.countries[0]!], withoutAddress: [] };
    expect(pickerRows(one, '', new Set(), 'No address yet').map((row) => row.label)).toEqual(['Lagos', 'Rivers']);
  });

  it('names a place, a state word and a postal word by country, with a generic word for the rest', () => {
    expect(placeLine(building.location, false)).toBe('Lekki, Lagos');
    expect(placeLine(building.location, true)).toBe('Lekki, Lagos, Nigeria');
    expect(placeLine(null, true)).toBeNull();
    expect([stateWordOf('GH'), stateWordOf('KE'), stateWordOf('ZA'), stateWordOf('NG'), stateWordOf('PE'), stateWordOf(null)]).toEqual(['Region', 'County', 'Province', 'State', 'State, region or province', 'State']);
    expect([postalWordOf('GB', 'Postal code'), postalWordOf('GH', 'Postal code'), postalWordOf('NG', 'Postal code')]).toEqual(['Postcode', 'Digital address', 'Postal code']);
  });

  it('names a time zone with its offset, and falls back to the IANA name', () => {
    const june = new Date('2026-06-01T12:00:00Z');
    expect(timeZoneLabel('Africa/Lagos', june)).toBe('West Africa Time (GMT+1)');
    expect(timeZoneLabel('Not/AZone', june)).toBe('Not/AZone');
  });
});

describe('filters', () => {
  it('reads a filter from the address and writes it back', () => {
    const filter = filterOf({ q: 'board', kind: 'rooms', s: 'NG-LA,GH-AA', b: 'osu', fl: 'f-1' });
    expect(filter).toEqual({ q: 'board', kind: 'rooms', places: { countries: [], states: ['NG-LA', 'GH-AA'], buildings: ['osu'] }, floor: 'f-1', others: false });
    expect(searchOf(filter)).toEqual({ q: 'board', kind: 'rooms', c: undefined, s: 'NG-LA,GH-AA', b: 'osu', fl: 'f-1', others: undefined });
    expect(isFiltered(filterOf({}))).toBe(false);
    expect(validateRoomsSearch({ kind: 'cars', b: 'a,b', s: 'NG-LA;drop', fl: 7, others: 'yes' })).toEqual({ q: undefined, kind: undefined, c: undefined, s: undefined, b: 'a,b', fl: '7', others: undefined });
  });

  it('asks for the resources in no building with hasBuilding=false, and counts that as a filter', () => {
    const others = filterOf(validateRoomsSearch({ others: true }));
    expect(others.others).toBe(true);
    expect(isFiltered(others)).toBe(true);
    expect(searchOf(others)).toMatchObject({ others: true });
    expect(listQueryOf(others, '', null)).toMatchObject({ hasBuilding: false, buildingIds: [] });
    expect(listQueryOf(filterOf({}), '', null).hasBuilding).toBeUndefined();
    const typed = filterOf(validateRoomsSearch({ others: 'true', b: 'osu', s: 'NG-LA', fl: 'f-1' }));
    expect(typed.places).toEqual({ countries: [], states: [], buildings: [] });
    expect(typed.floor).toBeNull();
    expect(listQueryOf(typed, '', null)).toMatchObject({ hasBuilding: false, buildingIds: [] });
  });

  it('asks the server with the places as they are chosen, and for a floor only within one building', () => {
    const one = filterOf({ b: 'tra', fl: 'f-1', kind: 'equipment' });
    expect(oneBuildingOf(tree, one.places)).toBe('tra');
    expect(listQueryOf(one, ' van ', 'tra')).toEqual({ search: 'van', category: 'equipment', countries: [], states: [], buildingIds: ['tra'], floorIds: ['f-1'], hasBuilding: undefined });
    const lagos = filterOf({ s: 'NG-LA', fl: 'f-1' });
    expect(oneBuildingOf(tree, lagos.places)).toBeNull();
    expect(listQueryOf(lagos, '', null)).toMatchObject({ states: ['NG-LA'], floorIds: undefined, search: undefined, category: undefined });
    expect(oneBuildingOf(tree, { countries: [], states: ['NG-RI'], buildings: [] })).toBe('tra');
  });
});

const reportRow = (patch: Partial<ImportReportRow>): ImportReportRow => ({ row: 1, status: 'created', key: 'LOS-HQ / Lagoon', id: null, ...patch });

describe('upload report', () => {
  it('says what an update changes, in words, with moves and lists named plainly', () => {
    expect(whatOf('resources', reportRow({ status: 'updated', changes: [{ field: 'capacity', from: 8, to: 10 }] }))).toBe('capacity 8 → 10');
    expect(whatOf('resources', reportRow({ status: 'updated', changes: [{ field: 'floorId', from: 'f-1', to: 'f-2' }, { field: 'description', from: null, to: 'Glass room' }] }))).toBe('new floor, description — → Glass room');
    expect(whatOf('buildings', reportRow({ status: 'updated', changes: [{ field: 'floors', from: 3, to: 4 }] }))).toBe('adds 1 floor');
    expect(whatOf('resources', reportRow({ status: 'updated', changes: [{ field: 'features', from: 2, to: 3 }] }))).toBe('features 2 → 3');
    expect(whatOf('resources', reportRow({ status: 'unchanged' }))).toBe('no changes');
    expect(whatOf('resources', reportRow({ status: 'created' }))).toBe('new');
  });

  it('says why a row is skipped from the server’s reason code and the details it names, never its words', () => {
    const skipped = (reason: string, context: Record<string, string> = {}, kind: 'resources' | 'buildings' = 'resources') => whatOf(kind, reportRow({ status: 'skipped', reason, context }));
    expect(skipped('unknown_floor', { building: 'Lagos HQ', floor: '4' })).toBe('Lagos HQ has no floor called 4.');
    expect(skipped('unknown_building', { building: 'LOS-XX' })).toBe('There’s no building with the ID LOS-XX. Add it first, or fix the row.');
    expect(skipped('unknown_feature', { feature: 'Hologram' })).toBe('There’s no feature called Hologram. Add it on the Features tab first.');
    expect(skipped('missing_field', { field: 'kind' })).toBe('No kind. Add it and upload again.');
    expect(skipped('invalid_value', { field: 'capacity', value: 'six' })).toBe('“six” isn’t a valid capacity. Use a whole number from 1 to 9999.');
    expect(skipped('name_taken', { building: '', name: 'Van' })).toBe('There’s already a resource called Van with no building.');
    expect(skipped('constructor')).toBe('This row can’t be added. Check it and upload again.');
    expect(skipped('name_taken', { name: 'Lagos HQ' }, 'buildings')).toBe('You already have a building called Lagos HQ.');
    expect(skipped('state_required', { country: 'Ghana' }, 'buildings')).toBe('Ghana needs a state, region or province.');
    expect(skipped('location_required')).toBe('A meeting space needs a building and a floor.');
    expect(skipped('something_new')).toBe('This row can’t be added. Check it and upload again.');
  });
});

const details = (patch: Partial<ResourceDetails> = {}): ResourceDetails => ({
  _id: 'r-1',
  category: 'meeting_space',
  name: 'Lagoon',
  type: 'Meeting room',
  tenant: 't-1',
  location: { building: { _id: 'b-1', name: 'Lagos HQ', code: 'LOS-HQ', location: null }, floor: { _id: 'f-2', name: 'Floor 2' }, section: 'East wing' },
  capacity: 8,
  features: [{ _id: 'ft-1', name: 'TV screen', type: 'other' }],
  description: null,
  adminNote: 'Remote in the drawer',
  calendarName: 'Lagos HQ-2-East wing-Lagoon (8)',
  email: 'lagoon.los-hq.northwind@resource.yahel.example',
  createdAt: '2026-12-07T09:00:00.000Z',
  updatedAt: '2026-12-07T09:00:00.000Z',
  booking: { bookers: [{ type: 'organisation' }], maxDuration: null },
  ...patch,
});

describe('the resource form', () => {
  it('starts on the building’s top floor, and finds what is missing before sending', () => {
    const draft = emptyDraft(building);
    expect(draft).toMatchObject({ building: 'b-1', floor: 'f-2', category: 'meeting_space' });
    expect(draftErrors(draft, building)).toEqual({ name: 'Give it a name people will recognise.', capacity: 'Add how many people it seats.' });
    expect(draftErrors({ ...draft, name: 'Creek', category: 'equipment' }, building)).toEqual({});
    expect(draftErrors({ ...draft, name: 'Creek', capacity: '6', floor: 'gone' }, building)).toEqual({ floor: 'That floor isn’t in the building any more. Choose another.' });
    expect(draftErrors({ ...draft, name: 'Creek', capacity: '6', building: null }, null)).toEqual({ building: 'Choose a building.' });
    expect(draftErrors({ ...draft, name: 'Creek', capacity: '6', floor: null }, building)).toEqual({ floor: 'Choose a floor.' });
  });

  it('accepts equipment the server keeps in no building, or in a building on no floor, and sends no place for it', () => {
    const van = { ...emptyDraft(building), category: 'equipment' as const, name: 'Van', building: null, floor: null };
    expect(draftErrors(van, null)).toEqual({});
    expect(draftErrors({ ...van, building: 'b-1' }, building)).toEqual({});
    expect(createBodyOf(van)).not.toHaveProperty('location');
    expect(createBodyOf({ ...van, building: 'b-1' })).toMatchObject({ location: { building: 'b-1', floor: undefined } });
  });

  it('reads a resource with no building or floor, and gives it one', () => {
    const van = details({ category: 'equipment', capacity: null, location: { building: null, floor: null, section: null } });
    const before = draftOf(van);
    expect(before).toMatchObject({ building: null, floor: null, section: '', capacity: '' });
    expect(updateBodyOf(before, { ...before, building: 'b-1', floor: 'f-g' })).toEqual({ location: { building: 'b-1', floor: 'f-g', section: '' } });
  });

  it('sends a new resource trimmed, with a capacity whenever it is set and without a hidden note', () => {
    const draft = { ...emptyDraft(building), name: ' Creek ', type: ' ', section: 'West wing', capacity: '6', features: ['ft-1'], note: 'secret' };
    expect(createBodyOf(draft)).toEqual({ category: 'meeting_space', name: 'Creek', type: undefined, location: { building: 'b-1', floor: 'f-2', section: 'West wing' }, capacity: 6, features: ['ft-1'], description: undefined, adminNote: undefined });
    expect(createBodyOf({ ...draft, category: 'equipment' })).toMatchObject({ category: 'equipment', capacity: 6 });
    expect(createBodyOf({ ...draft, category: 'equipment', capacity: '' })).not.toHaveProperty('capacity');
    expect(draftCalendarName(draft, building)).toBe('Lagos HQ-2-West wing-Creek (6)');
    expect(draftCalendarName({ ...draft, category: 'equipment', name: 'Laptops', section: '', capacity: '12' }, building)).toBe('Lagos HQ-2-Laptops (12)');
  });

  it('needs a capacity for a meeting space only: equipment may have one or none', () => {
    const draft = { ...emptyDraft(building), name: 'Laptops', category: 'equipment' as const };
    expect(draftErrors(draft, building)).toEqual({});
    expect(draftErrors({ ...draft, capacity: '12' }, building)).toEqual({});
    expect(draftErrors({ ...draft, category: 'meeting_space' }, building)).toEqual({ capacity: 'Add how many people it seats.' });
  });

  it('sets, changes and clears an equipment count on edit, clearing it with null', () => {
    const laptops = draftOf(details({ category: 'equipment', name: 'Laptops', capacity: 12 }));
    expect(laptops.capacity).toBe('12');
    expect(updateBodyOf(laptops, { ...laptops, capacity: '12' })).toEqual({});
    expect(updateBodyOf(laptops, { ...laptops, capacity: '15' })).toEqual({ capacity: 15 });
    expect(updateBodyOf(laptops, { ...laptops, capacity: '' })).toEqual({ capacity: null });
    const projector = draftOf(details({ category: 'equipment', name: 'Projector', capacity: null }));
    expect(updateBodyOf(projector, { ...projector, capacity: '2' })).toEqual({ capacity: 2 });
    expect(updateBodyOf(projector, projector)).toEqual({});
  });

  it('sends only what an edit changed', () => {
    const before = draftOf(details());
    expect(updateBodyOf(before, before)).toEqual({});
    expect(updateBodyOf(before, { ...before, capacity: '10', note: '' })).toEqual({ capacity: 10, adminNote: '' });
    expect(updateBodyOf(before, { ...before, floor: 'f-g' })).toEqual({ location: { building: 'b-1', floor: 'f-g', section: 'East wing' } });
  });

  it('reads outside bookers as people or domains, and leaves out its own, repeats and nonsense', () => {
    const entries = readOutside('partner.example, Ada@Outside.example; bob@northwind.example lagos.northwind.example mabi.example not-an-address partner.example', outsideOf([{ type: 'domain', domain: 'mabi.example' }]), ['northwind.example']);
    expect(entries.map((entry) => [entry.value, entry.why])).toEqual([
      ['partner.example', 'domain'],
      ['ada@outside.example', 'person'],
      ['bob@northwind.example', 'inside'],
      ['lagos.northwind.example', 'inside'],
      ['mabi.example', 'already'],
      ['not-an-address', 'bad'],
    ]);
  });
});

describe('who can book', () => {
  const design = { _id: 'g-1', name: 'Design', email: 'design@northwind.example' };
  const outside = [{ type: 'person' as const, email: 'ada@outside.example' }, { type: 'domain' as const, domain: 'partner.example' }];

  it('reads everyone, certain groups or no one from the bookers list, with the outside ones apart', () => {
    expect(accessOf([{ type: 'organisation' }, ...outside])).toBe('everyone');
    expect(accessOf([groupBooker(design), ...outside])).toBe('selected');
    expect(accessOf(outside)).toBe('no_one');
    expect(accessOf([])).toBe('no_one');
    expect(groupIdsOf([groupBooker(design), ...outside])).toEqual(['g-1']);
    expect(outsideOf([{ type: 'organisation' }, ...outside])).toEqual([
      { kind: 'person', value: 'ada@outside.example' },
      { kind: 'domain', value: 'partner.example' },
    ]);
  });

  it('builds the whole list to send: who inside replaced, outside ones kept, added or taken away, a group by its id', () => {
    const now = [{ type: 'organisation' as const }, ...outside];
    expect(inputsOf(withInside(now, [groupBooker(design)]))).toEqual([{ type: 'group', group: 'g-1' }, { type: 'person', email: 'ada@outside.example' }, { type: 'domain', domain: 'partner.example' }]);
    expect(inputsOf(withInside(now, []))).toEqual([{ type: 'person', email: 'ada@outside.example' }, { type: 'domain', domain: 'partner.example' }]);
    expect(inputsOf(withOutside([{ type: 'organisation' }], [{ kind: 'domain', value: 'mabi.example' }]))).toEqual([{ type: 'organisation' }, { type: 'domain', domain: 'mabi.example' }]);
    expect(inputsOf(withoutOutside(now, ['partner.example']))).toEqual([{ type: 'organisation' }, { type: 'person', email: 'ada@outside.example' }]);
  });
});

describe('room settings', () => {
  const saved: RoomSettings = {
    _id: 's-1',
    tenant: 't-1',
    release: { enabled: true, noCheckInAfterMinutes: 10, noCheckIn: true, releaseDeclinedRecurring: true, emailOrganiser: true, neverRelease: [{ _id: 'r-2', name: 'Harmattan', building: { _id: 'b-1', name: 'Lagos HQ' } }] },
    limits: { maxDuration: '4h', horizon: '6m' },
    newResourceAccess: 'everyone',
    createdAt: '2026-12-07T09:00:00.000Z',
    updatedAt: '2026-12-07T09:00:00.000Z',
  };

  it('sends only the parts that changed, each whole, with the rooms that never release as ids', () => {
    expect(settingsChanges(saved, structuredClone(saved))).toEqual({});
    expect(settingsChanges(saved, { ...saved, release: { ...saved.release, noCheckIn: false }, newResourceAccess: 'no_one' })).toEqual({
      release: { enabled: true, noCheckInAfterMinutes: 10, noCheckIn: false, releaseDeclinedRecurring: true, emailOrganiser: true, neverRelease: ['r-2'] },
      newResourceAccess: 'no_one',
    });
    expect(settingsChanges(saved, { ...saved, limits: { maxDuration: '1h', horizon: '6m' } })).toEqual({ limits: { maxDuration: '1h', horizon: '6m' } });
  });
});

describe('refusals', () => {
  const refused = (code: string, status = 409, details: Record<string, unknown> = {}) => new ApiError({ status, code, message: 'Server words', details });

  it('says each refusal in plain words and never shows the server’s', () => {
    expect(failureOf(refused('FLOOR_IN_USE'))).toBe('A floor you removed still has resources on it. Move them first, or keep the floor.');
    expect(failureOf(refused('FLOOR_IN_USE', 409, { floors: [{ floorId: 'f-1', name: 'Floor 1', resourceCount: 3 }] }))).toBe('Floor 1 (3 resources) still has resources on it. Move them first, or keep the floor.');
    expect(failureOf(refused('FLOOR_IN_USE', 409, { floors: [{ name: 'G', resourceCount: 1 }, { name: 'Floor 1', resourceCount: 2 }] }))).toBe('G (1 resource) and Floor 1 (2 resources) still have resources on them. Move them first, or keep those floors.');
    expect(failureOf(refused('RESOURCE_LOCATION_REQUIRED', 422))).toBe('A meeting space needs a building and a floor. Choose them and try again.');
    expect(failureOf(refused('ADDRESS_UNAVAILABLE'))).toBe('A booking address for this name is already in use. Try another name.');
    expect(failureOf(refused('VALIDATION_ERROR', 422, { organisationMaxDuration: '4h' }))).toBe('A room can only set a shorter limit than the organisation’s.');
    expect(failureOf(refused('VALIDATION_ERROR', 422, { unknownGroups: ['g-9'] }))).toBe('A group you chose isn’t in the organisation any more. Choose again.');
    expect(failureOf(refused('VALIDATION_ERROR', 422))).toBe('Some details aren’t right. Check them and try again.');
    expect(failureOf(refused('BUILDING_LOCATION_INVALID', 422))).toBe('That place doesn’t match the country. Check the country, state and time zone.');
    expect(failureOf(refused('RESOURCE_NAME_TAKEN'))).toBe('That building already has a resource with that name.');
    expect(failureOf(refused('DUPLICATE_RECORD'))).toBe('That building already has a resource with that name.');
    expect(failureOf(refused('MFA_REQUIRED', 403))).toMatch(/second step/);
    expect(failureOf(refused('NETWORK_ERROR', 0))).toBe('You’re offline. Check your connection and try again.');
    expect(failureOf(refused('SOMETHING_NEW', 500))).toBe('Something went wrong on our side. Try again.');
    expect(failureOf(new Error('boom'))).toBe('Something went wrong on our side. Try again.');
  });

  it('reads what a refused who-can-book save names, and takes exactly that out of the list', () => {
    const error = refused('VALIDATION_ERROR', 422, { invalidEntries: [{ value: 'Mabi.example', reason: 'own_domain' }], unknownGroups: ['g-2', 7] });
    const refusal = bookersRefusalOf(error)!;
    expect(refusal).toEqual({ entries: [{ value: 'mabi.example', reason: 'own_domain' }], groups: ['g-2'] });
    expect(bookersRefusalOf(refused('VALIDATION_ERROR', 422, { organisationMaxDuration: '4h' }))).toBeNull();
    expect(bookersRefusalOf(refused('RESOURCE_NOT_FOUND', 404, { unknownGroups: ['g-2'] }))).toBeNull();
    const list = [
      groupBooker({ _id: 'g-1', name: 'Design', email: 'design@northwind.example' }),
      groupBooker({ _id: 'g-2', name: 'Support', email: 'support@northwind.example' }),
      { type: 'domain' as const, domain: 'MABI.example' },
      { type: 'person' as const, email: 'ada@mabi.example' },
    ];
    expect(inputsOf(withoutRefused(list, refusal))).toEqual([{ type: 'group', group: 'g-1' }, { type: 'person', email: 'ada@mabi.example' }]);
  });

  it('says a refused booker by name, and a toast for certain groups with none ticked says no one can book it', () => {
    const r = resourcesMessages.page.refused;
    expect(r.entry.own_domain('partner@acme.example', 'Northwind Studio')).toBe('partner@acme.example is now inside Northwind Studio, so it can’t be an outside booker.');
    expect(r.group(null)).toBe('A group you chose isn’t in the organisation any more.');
    expect(r.remove(2)).toBe('Remove them and save');
    expect(resourcesMessages.page.whoSaved('selected', 'Lagoon', 'Northwind Studio', 0)).toBe('No one can book Lagoon until you pick a group.');
    expect(resourcesMessages.page.whoSaved('selected', 'Lagoon', 'Northwind Studio', 2)).toBe('Who can book Lagoon is saved.');
  });

  it('reads how many resources keep a building from being deleted, and when something is gone', () => {
    expect(resourcesLeft(refused('BUILDING_NOT_EMPTY', 409, { resourceCount: 4 }))).toBe(4);
    expect(resourcesLeft(refused('FLOOR_IN_USE'))).toBeNull();
    expect(isGone(refused('RESOURCE_NOT_FOUND', 404))).toBe(true);
    expect(isGone(refused('FORBIDDEN', 403))).toBe(false);
  });

  it('reads the outside entries the server refused, and a longest booking over the organisation’s', () => {
    const invalid = refused('VALIDATION_ERROR', 422, { invalidEntries: [{ value: 'Ada@Northwind.example', reason: 'own_domain' }, { value: 'nope', reason: 'not_email' }, { value: 'x', reason: 'mystery' }] });
    expect(refusedEntries(invalid)).toEqual([
      { value: 'ada@northwind.example', reason: 'own_domain' },
      { value: 'nope', reason: 'not_email' },
    ]);
    expect(refusedEntries(refused('VALIDATION_ERROR', 422))).toEqual([]);
    expect(isLongerThanOrganisation(refused('VALIDATION_ERROR', 422, { organisationMaxDuration: '1h' }))).toBe(true);
    expect(isLongerThanOrganisation(refused('VALIDATION_ERROR', 422))).toBe(false);
  });

  it('says why a whole file was refused, and nothing for another refusal', () => {
    expect(fileRefusalOf(refused('BAD_REQUEST', 413))).toBe('The file is too big. Split it and upload each part.');
    expect(fileRefusalOf(refused('VALIDATION_ERROR', 422, { maxBytes: 512 * 1024 }))).toBe('The file is bigger than 512 KB. Split it and upload each part.');
    expect(fileRefusalOf(refused('VALIDATION_ERROR', 422, { maxBytes: 1048576 }))).toBe('The file is bigger than 1 MB. Split it and upload each part.');
    expect(fileRefusalOf(refused('VALIDATION_ERROR', 422, { missingHeaders: ['Name', 'Kind'] }))).toBe('The file has no “Name” and “Kind” columns. Start from the template.');
    expect(fileRefusalOf(refused('VALIDATION_ERROR', 422, { csvErrors: [{ line: 3, message: 'x' }] }))).toBe('The file isn’t readable as CSV: check line 3. Save it as CSV from your spreadsheet and choose it again.');
    expect(fileRefusalOf(refused('VALIDATION_ERROR', 422, { maxRows: 500, rows: 612 }))).toBe('A file can have up to 500 rows. Split it and upload each part.');
    expect(fileRefusalOf(refused('VALIDATION_ERROR', 422))).toBe('That file can’t be uploaded. Save it as CSV and choose it again.');
    expect(fileRefusalOf(refused('FORBIDDEN', 403))).toBeNull();
    expect(fileRefusalOf(new Error('boom'))).toBeNull();
  });
});

const pageOf = <T>(items: T[], page: number, nextPage: number | null): Page<T> => ({ items, meta: { page, limit: 6, total: 20, totalPages: 4, nextPage, previousPage: null } });

describe('queries', () => {
  it('loads every page of buildings, keeping the missing-address count', async () => {
    const list = vi.fn((query: { page: number }) => Promise.resolve({ ...pageOf([{ ...building, _id: `b-${query.page}` }], query.page, query.page < 3 ? query.page + 1 : null), meta: { ...pageOf([], query.page, query.page < 3 ? query.page + 1 : null).meta, missingAddressCount: 2 } }));
    const session = { admin: { tenants: { buildings: { list } } } } as unknown as AdminSession;
    const answer = await new QueryClient().fetchQuery(allBuildingsQuery(session, 't-1'));
    expect(answer.items.map((one) => one._id)).toEqual(['b-1', 'b-2', 'b-3']);
    expect(answer.missingAddressCount).toBe(2);
    expect(list.mock.calls.map(([query]) => query)).toEqual([1, 2, 3].map((page) => ({ sort: 'name', order: 'ASC', page, limit: 100 })));
  });

  it('shows six buildings first, then asks for two pages of six at once', async () => {
    const byBuilding = vi.fn((query: { page: number }) => Promise.resolve(pageOf<ResourceGroup>([], query.page, query.page < 4 ? query.page + 1 : null)));
    const session = { admin: { tenants: { resources: { byBuilding } } } } as unknown as AdminSession;
    const options = resourceGroupsQuery(session, 't-1', { states: ['NG-LA'] }, 3);
    const fn = options.queryFn as (context: { pageParam: number }) => Promise<Page<ResourceGroup>>;
    expect((await fn({ pageParam: 1 })).meta.nextPage).toBe(2);
    expect((await fn({ pageParam: 2 })).meta.nextPage).toBe(4);
    expect(byBuilding.mock.calls.map(([query]) => query)).toEqual([1, 2, 3].map((page) => ({ states: ['NG-LA'], perBuilding: 3, page, limit: 6 })));
    expect(options.queryKey).toEqual(['resources', 't-1', 'groups', { states: ['NG-LA'] }, 3]);
  });

  it('loads every page of features A to Z, keeping the server’s total', async () => {
    const feature = (n: number): ResourceFeature => ({ _id: `ft-${n}`, tenant: 't-1', name: `Feature ${n}`, type: 'other', usedBy: 0, createdAt: '2026-12-07T09:00:00.000Z', updatedAt: '2026-12-07T09:00:00.000Z' });
    const list = vi.fn((query: { page: number }) => Promise.resolve({ items: [feature(query.page)], meta: { page: query.page, limit: 100, total: 2, totalPages: 2, nextPage: query.page < 2 ? query.page + 1 : null, previousPage: null } }));
    const session = { admin: { tenants: { resourceFeatures: { list } } } } as unknown as AdminSession;
    const answer = await new QueryClient().fetchQuery(featuresQuery(session, 't-1'));
    expect(answer).toEqual({ items: [feature(1), feature(2)], total: 2 });
    expect(list.mock.calls.map(([query]) => query)).toEqual([1, 2].map((page) => ({ sort: 'name', order: 'ASC', page, limit: 100 })));
  });
});

describe('long lists', () => {
  const f = (name: string, type: ResourceFeature['type'], usedBy: number): ResourceFeature => ({ _id: name, tenant: 't', name, type, usedBy, createdAt: '', updatedAt: '' });
  const list = [f('TV screen', 'other', 154), f('Air conditioning', 'other', 120), f('Ceiling camera', 'video_conferencing', 0), f('Speakerphone', 'telephony', 0), f('Dual screens', 'video_conferencing', 0), f('Conference phone', 'telephony', 70)];

  it('lists features A to Z, by most or least use with ties A to Z, searched by name or type and filtered by type or Not used', () => {
    expect(featuresShown(list, '', 'all', 'name').map((one) => one.name)).toEqual(['Air conditioning', 'Ceiling camera', 'Conference phone', 'Dual screens', 'Speakerphone', 'TV screen']);
    expect(featuresShown(list, '', 'all', 'most').map((one) => one.name).slice(0, 3)).toEqual(['TV screen', 'Air conditioning', 'Conference phone']);
    expect(featuresShown(list, '', 'all', 'least').map((one) => one.name).slice(0, 3)).toEqual(['Ceiling camera', 'Dual screens', 'Speakerphone']);
    expect(featuresShown(list, 'screen', 'all', 'name').map((one) => one.name)).toEqual(['Dual screens', 'TV screen']);
    expect(featuresShown(list, 'telephony', 'all', 'name').map((one) => one.name)).toEqual(['Conference phone', 'Speakerphone']);
    expect(featuresShown(list, '', 'unused', 'name')).toHaveLength(3);
    expect(featuresShown(list, 'screen', 'telephony', 'name')).toEqual([]);
    expect(filterCounts(list)).toEqual({ all: 6, video_conferencing: 2, telephony: 2, other: 2, unused: 3 });
  });

  it('picks the five most used features, ties A to Z, leaving out the unused', () => {
    expect(mostUsedOf(list)).toEqual(['TV screen', 'Air conditioning', 'Conference phone']);
  });

  it('names a room’s floor and seats, one seat in the singular, and a building once when its city has its name', () => {
    expect(resourcesMessages.settings.roomDetail('Floor 1', 18)).toBe('Floor 1 · 18 seats');
    expect(resourcesMessages.settings.roomDetail('Ground floor', 1)).toBe('Ground floor · 1 seat');
    expect(resourcesMessages.settings.roomsGroup('Marina HQ', 'Lagos')).toBe('Marina HQ, Lagos');
    expect(resourcesMessages.settings.roomsGroup('Ikoyi', 'Ikoyi')).toBe('Ikoyi');
    expect(resourcesMessages.settings.roomsGroupDetail(1, 35)).toBe('1 of 35 chosen');
    expect(resourcesMessages.settings.roomsGroupDetail(0, 1)).toBe('1 room');
  });
});
