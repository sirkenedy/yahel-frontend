import { ApiError } from '@yahel/api-client';
import type { Building, BuildingLocations, Page, ResourceDetails, ResourceGroup, RoomSettings } from '@yahel/api-client';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { AdminSession } from '../../shared/admin-session';
import { failureOf, isBuildingListMissing, isGone, resourcesLeft } from './failures';
import { filterOf, isFiltered, listQueryOf, oneBuildingOf, searchOf, validateRoomsSearch } from './filters';
import { bookingAddressOf, buildingCodeOf, calendarNameOf, cleanCode, floorCode, isCodeValid, nextFloorName, slugOf } from './naming';
import { idsOf, noPlaces, pickerRows, placeLine, placesLabel, placesOf, postalWordOf, stateWordOf, tickOf, timeZoneLabel } from './places';
import { allBuildingsQuery, resourceGroupsQuery } from './queries';
import { readOutside } from './resource-dialogs';
import { buildingsFile, csvRows, readBuildingsFile, readResourcesFile, resourcesFile } from './resource-file';
import { createBodyOf, draftCalendarName, draftErrors, draftOf, emptyDraft, updateBodyOf } from './resource-form';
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

  it('guesses the Calendar name from building, floor, section, name and, for a room, capacity', () => {
    expect(calendarNameOf({ building: 'Trans Amadi', floor: 'Floor 1', section: '', name: 'Bonny', category: 'meeting_space', capacity: 6 })).toBe('Trans Amadi-1-Bonny (6)');
    expect(calendarNameOf({ building: 'Lagos HQ', floor: 'Floor 2', section: 'East wing', name: ' Lagoon ', category: 'meeting_space', capacity: 8 })).toBe('Lagos HQ-2-East wing-Lagoon (8)');
    expect(calendarNameOf({ building: 'Lagos HQ', floor: 'Ground floor', section: '', name: 'Van', category: 'equipment', capacity: 4 })).toBe('Lagos HQ-G-Van');
    expect(calendarNameOf({ building: null, floor: null, section: '', name: '', category: 'meeting_space', capacity: null })).toBe('Name');
  });

  it('guesses the booking address only with a building and a domain, accents dropped', () => {
    expect(bookingAddressOf('Bonny Island', 'PHC-TRA', 'northwind.example')).toBe('bonny-island.phc-tra@resource.northwind.example');
    expect(bookingAddressOf('Ẹ̀kọ́', 'LOS-HQ', 'northwind.example')).toBe('eko.los-hq@resource.northwind.example');
    expect(bookingAddressOf('', 'LOS-HQ', 'northwind.example')).toBe('resource.los-hq@resource.northwind.example');
    expect(bookingAddressOf('Lagoon', null, 'northwind.example')).toBeNull();
    expect(bookingAddressOf('Lagoon', 'LOS-HQ', null)).toBeNull();
    expect(slugOf('  Café -- Room  ')).toBe('cafe-room');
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
    expect(filter).toEqual({ q: 'board', kind: 'rooms', places: { countries: [], states: ['NG-LA', 'GH-AA'], buildings: ['osu'] }, floor: 'f-1' });
    expect(searchOf(filter)).toEqual({ q: 'board', kind: 'rooms', c: undefined, s: 'NG-LA,GH-AA', b: 'osu', fl: 'f-1' });
    expect(isFiltered(filterOf({}))).toBe(false);
    expect(validateRoomsSearch({ kind: 'cars', b: 'a,b', s: 'NG-LA;drop', fl: 7 })).toEqual({ q: undefined, kind: undefined, c: undefined, s: undefined, b: 'a,b', fl: '7' });
  });

  it('asks the server with the places as they are chosen, and for a floor only within one building', () => {
    const one = filterOf({ b: 'tra', fl: 'f-1', kind: 'equipment' });
    expect(oneBuildingOf(tree, one.places)).toBe('tra');
    expect(listQueryOf(one, ' van ', 'tra')).toEqual({ search: 'van', category: 'equipment', countries: [], states: [], buildingIds: ['tra'], floorIds: ['f-1'] });
    const lagos = filterOf({ s: 'NG-LA', fl: 'f-1' });
    expect(oneBuildingOf(tree, lagos.places)).toBeNull();
    expect(listQueryOf(lagos, '', null)).toMatchObject({ states: ['NG-LA'], floorIds: undefined, search: undefined, category: undefined });
    expect(oneBuildingOf(tree, { countries: [], states: ['NG-RI'], buildings: [] })).toBe('tra');
  });
});

describe('files', () => {
  it('reads quoted cells, a heading row and a byte-order mark, with commas or semicolons', () => {
    expect(csvRows('﻿name,features\r\n"Creek, west","TV screen; Whiteboard"\n\n').rows).toEqual([
      ['name', 'features'],
      ['Creek, west', 'TV screen; Whiteboard'],
    ]);
    expect(csvRows('name;features\nCreek;"TV screen, Whiteboard"').separator).toBe(';');
  });

  it('builds the resources template and current list, guarding against formulas', () => {
    expect(resourcesFile().text).toBe('name,kind,building,floor,capacity,features\r\n');
    expect(resourcesFile([{ name: '=Lagoon', category: 'meeting_space', building: 'Lagos HQ', floor: 'Floor 2', capacity: 8, features: ['TV screen', 'Whiteboard'] }]).text).toBe(
      "name,kind,building,floor,capacity,features\r\n'=Lagoon,room,Lagos HQ,Floor 2,8,\"TV screen; Whiteboard\"\r\n",
    );
    expect(buildingsFile([{ name: 'Wuse 2', code: 'ABV-WS2', country: 'NG', state: 'FC', city: 'Abuja', floors: ['G', '1'] }]).text).toBe('name,ID,country,state,city,street,postal code,floors\r\nWuse 2,ABV-WS2,NG,FC,Abuja,,,"G; 1"\r\n');
  });

  it('reads a resources file into rows, in any column order, and names the first row it can’t read', () => {
    const text = 'Kind,Name,Building,Floor,Capacity,Features\nroom,Creek,Lagos HQ,Floor 2,6,TV screen; Whiteboard\nEquipment,Van,LOS-HQ,G,,';
    expect(readResourcesFile(text)).toEqual({
      ok: true,
      rows: [
        { name: 'Creek', category: 'meeting_space', building: 'Lagos HQ', floor: 'Floor 2', capacity: 6, features: ['TV screen', 'Whiteboard'] },
        { name: 'Van', category: 'equipment', building: 'LOS-HQ', floor: 'G', features: [] },
      ],
    });
    expect(readResourcesFile('name,kind,building,floor\nCreek,car,Lagos HQ,2')).toEqual({ ok: false, problem: 'Row 1: “car” isn’t a kind. Use room or equipment.' });
    expect(readResourcesFile('name,kind,building,floor,capacity\nCreek,room,Lagos HQ,2,six')).toEqual({ ok: false, problem: 'Row 1: capacity must be a whole number from 1 to 9999.' });
    expect(readResourcesFile('name,kind,building,floor\nCreek,room,,2')).toEqual({ ok: false, problem: 'Row 1 has no building.' });
    expect(readResourcesFile('name,kind,building\nCreek,room,HQ')).toEqual({ ok: false, problem: 'The file has no “floor” column. Start from the template.' });
    expect(readResourcesFile('name,kind,building,floor\n')).toEqual({ ok: false, problem: 'The file has no rows. Add one row per line under the headings.' });
    expect(readResourcesFile(`name,kind,building,floor\n${'A,room,HQ,1\n'.repeat(501)}`)).toEqual({ ok: false, problem: 'A file can have up to 500 rows. Split it and upload each part.' });
  });

  it('reads back a file it saved: cells guarded against formulas lose their guard', () => {
    const saved = buildingsFile([{ name: 'Annex', code: 'ANX-01', country: 'NG', state: 'LA', city: 'Ikeja', floors: ['-1', 'G'] }]).text;
    expect(saved).toContain("\"'-1; G\"");
    const back = resourcesFile([{ name: '+Lab', category: 'meeting_space', building: 'Annex', floor: '-1', capacity: 4 }]).text;
    expect(readResourcesFile(back)).toEqual({ ok: true, rows: [{ name: '+Lab', category: 'meeting_space', building: 'Annex', floor: '-1', capacity: 4, features: [] }] });
  });

  it('reads a buildings file, leaving the places for the server to check', () => {
    expect(readBuildingsFile('name,ID,country,state,city,street,postal code,floors\nWuse 2,abv-ws2,NG,FCT,Abuja,,,G; 1; 2\nKumasi office,,GH,,Kumasi,,,G')).toEqual({
      ok: true,
      rows: [
        { name: 'Wuse 2', code: 'ABV-WS2', state: 'FCT', country: 'NG', city: 'Abuja', floors: ['G', '1', '2'] },
        { name: 'Kumasi office', country: 'GH', city: 'Kumasi', floors: ['G'] },
      ],
    });
    expect(readBuildingsFile('name,country,city\nX,NG,Lagos')).toEqual({ ok: false, problem: 'The file has no “floors” column. Start from the template.' });
  });

  it('says what each checked row does', () => {
    expect(whatOf('resources', undefined, { row: 1, name: 'Lagoon', status: 'update', changes: [{ field: 'capacity', from: 8, to: 10 }] })).toBe('capacity 8 → 10');
    expect(whatOf('resources', { name: 'Creek', category: 'meeting_space', building: 'Lagos HQ', floor: 'Floor 2', capacity: 6 }, { row: 2, name: 'Creek', status: 'new' })).toBe('Lagos HQ, Floor 2 · capacity 6');
    expect(whatOf('resources', { name: 'Van', category: 'equipment', building: 'Lagos HQ', floor: 'G' }, { row: 3, name: 'Van', status: 'new' })).toBe('equipment · Lagos HQ, G');
    expect(whatOf('resources', undefined, { row: 4, name: 'Mezz', status: 'skipped', reason: 'Lagos HQ has no floor called 4.' })).toBe('Lagos HQ has no floor called 4.');
    expect(whatOf('buildings', { name: 'Wuse 2', country: 'NG', state: 'FCT', city: 'Abuja', floors: ['G', '1', '2'] }, { row: 1, name: 'Wuse 2', status: 'new' })).toBe('Abuja, FCT · 3 floors');
    expect(whatOf('buildings', undefined, { row: 2, name: 'Lagos HQ', status: 'update', changes: [{ field: 'floors', from: 'G, 1, 2', to: 'G, 1, 2, Floor 3' }] })).toBe('adds Floor 3');
  });
});

const details = (patch: Partial<ResourceDetails> = {}): ResourceDetails => ({
  _id: 'r-1',
  category: 'meeting_space',
  name: 'Lagoon',
  type: 'Meeting room',
  location: { building: { _id: 'b-1', name: 'Lagos HQ', code: 'LOS-HQ' }, floor: { _id: 'f-2', name: 'Floor 2' }, section: 'East wing' },
  capacity: 8,
  features: [{ _id: 'ft-1', name: 'TV screen', type: 'other' }],
  description: null,
  adminNote: 'Remote in the drawer',
  calendarName: 'Lagos HQ-2-East wing-Lagoon (8)',
  email: 'lagoon.los-hq@resource.northwind.example',
  createdAt: '2026-12-07T09:00:00.000Z',
  booking: { access: 'everyone', groups: [], units: [], maxDuration: null, horizon: null, externalBookers: [] },
  createdBy: null,
  upcomingBookings: null,
  usage: null,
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
  });

  it('sends a new resource trimmed, without a capacity for equipment and without a hidden note', () => {
    const draft = { ...emptyDraft(building), name: ' Creek ', type: ' ', section: 'West wing', capacity: '6', features: ['ft-1'], note: 'secret' };
    expect(createBodyOf(draft)).toEqual({ category: 'meeting_space', name: 'Creek', type: undefined, location: { building: 'b-1', floor: 'f-2', section: 'West wing' }, capacity: 6, features: ['ft-1'], description: undefined, adminNote: undefined });
    expect(createBodyOf({ ...draft, category: 'equipment' })).not.toHaveProperty('capacity');
    expect(draftCalendarName(draft, building)).toBe('Lagos HQ-2-West wing-Creek (6)');
  });

  it('sends only what an edit changed', () => {
    const before = draftOf(details());
    expect(updateBodyOf(before, before)).toEqual({});
    expect(updateBodyOf(before, { ...before, capacity: '10', note: '' })).toEqual({ capacity: 10, adminNote: '' });
    expect(updateBodyOf(before, { ...before, floor: 'f-g' })).toEqual({ location: { building: 'b-1', floor: 'f-g', section: 'East wing' } });
  });

  it('reads outside bookers as people or domains, and leaves out its own, repeats and nonsense', () => {
    const entries = readOutside('partner.example, Ada@Outside.example; bob@northwind.example lagos.northwind.example mabi.example not-an-address partner.example', [{ kind: 'domain', value: 'mabi.example' }], ['northwind.example']);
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

describe('room settings', () => {
  it('sends only the parts that changed, each whole', () => {
    const saved: RoomSettings = { release: { enabled: true, noCheckInAfterMinutes: 10, releaseDeclinedRecurring: true, emailOrganiser: true, neverRelease: [] }, limits: { maxDuration: '4h', horizon: '6m' }, newResourceAccess: 'everyone' };
    expect(settingsChanges(saved, structuredClone(saved))).toEqual({});
    expect(settingsChanges(saved, { ...saved, release: { ...saved.release, noCheckInAfterMinutes: 5 }, newResourceAccess: 'no_one' })).toEqual({ release: { ...saved.release, noCheckInAfterMinutes: 5 }, newResourceAccess: 'no_one' });
  });
});

describe('refusals', () => {
  const refused = (code: string, status = 409, details: Record<string, unknown> = {}) => new ApiError({ status, code, message: 'Server words', details });

  it('says each refusal in plain words and never shows the server’s', () => {
    expect(failureOf(refused('FLOOR_IN_USE'))).toBe('A floor you removed still has resources on it. Move them first, or keep the floor.');
    expect(failureOf(refused('BUILDING_LOCATION_INVALID', 422))).toBe('That place doesn’t match the country. Check the country, state and time zone.');
    expect(failureOf(refused('RESOURCE_NAME_TAKEN'))).toBe('That building already has a resource with that name.');
    expect(failureOf(refused('DUPLICATE_RECORD'))).toBe('That building already has a resource with that name.');
    expect(failureOf(refused('MFA_REQUIRED', 403))).toMatch(/second step/);
    expect(failureOf(refused('NETWORK_ERROR', 0))).toBe('You’re offline. Check your connection and try again.');
    expect(failureOf(refused('SOMETHING_NEW', 500))).toBe('Something went wrong on our side. Try again.');
    expect(failureOf(new Error('boom'))).toBe('Something went wrong on our side. Try again.');
  });

  it('reads how many resources keep a building from being deleted, and when something is gone', () => {
    expect(resourcesLeft(refused('BUILDING_NOT_EMPTY', 409, { resourceCount: 4 }))).toBe(4);
    expect(resourcesLeft(refused('FLOOR_IN_USE'))).toBeNull();
    expect(isGone(refused('RESOURCE_NOT_FOUND', 404))).toBe(true);
    expect(isGone(refused('FORBIDDEN', 403))).toBe(false);
  });

  it('reads a 404 from the building upload or download as not shipped yet, and nothing else', () => {
    expect(isBuildingListMissing('buildings', refused('RESOURCE_NOT_FOUND', 404))).toBe(true);
    expect(isBuildingListMissing('buildings', refused('BAD_REQUEST', 404))).toBe(true);
    expect(isBuildingListMissing('resources', refused('RESOURCE_NOT_FOUND', 404))).toBe(false);
    expect(isBuildingListMissing('buildings', refused('VALIDATION_ERROR', 400))).toBe(false);
    expect(isBuildingListMissing('buildings', refused('SOMETHING_ELSE', 404))).toBe(false);
    expect(isBuildingListMissing('buildings', new Error('boom'))).toBe(false);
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
});
