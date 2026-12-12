import { expect, test } from '@playwright/test';
import { directoryGroups, inheritPreview, overviewOf, removePreview, resolve, seedState, unitNodes } from './support/admin-directory-settings';
import type { PolicyWorld } from './support/admin-directory-settings';
import { groups as groupFixtures, people, units } from './support/admin-console-fixtures';

// The browser tests trust the mock to work settings out the way the backend's engine does; these check it on its own.
const gid = (local: string) => groupFixtures.find((one) => one.emailLocalPart === local)!._id;
const seats: Record<string, string[]> = {
  [gid('finance')]: [people.amara.globalIdentityId],
  [gid('design')]: [people.priya.globalIdentityId],
  // Lagos office holds Design, so Design's people are in it too.
  [gid('lagos')]: [people.kofi.globalIdentityId, people.tunde.globalIdentityId, people.priya.globalIdentityId],
  [gid('support')]: [people.kofi.globalIdentityId, people.chidi.globalIdentityId],
};
const world: PolicyWorld = {
  units: Object.values(units),
  members: Object.values(people),
  groups: directoryGroups('board'),
  peopleIn: (groupId) => new Set(seats[groupId] ?? []),
  unitOfPath: (path) => Object.values(units).find((one) => one.path === path)?._id ?? null,
};
const person = (member: (typeof people)[keyof typeof people]) => ({ globalIdentityId: member.globalIdentityId, unitId: world.unitOfPath(member.ouPath ?? '/')! });

test.describe('the Directory settings mock’s engine', () => {
  test.skip(({ isMobile }) => isMobile, 'Pure logic: one project is enough.');

  test('a set group beats the unit; a group not set yet is skipped; then the nearest unit with a setting', () => {
    const state = seedState('board', world.groups);
    const amara = resolve(state, world, 'contents', person(people.amara));
    expect(amara.value).toEqual({ groups: true, contacts: false });
    expect(amara.source).toEqual({ type: 'group', unit: null, group: { _id: gid('finance'), name: 'Finance' } });
    expect(amara.trace.map((step) => [step.type, step.applies])).toEqual([['group', true], ['organisation', false]]);

    state.groups.contents.unshift({ group: gid('design'), value: null });
    expect(resolve(state, world, 'contents', person(people.priya)).source?.type).toBe('organisation');

    state.units.contents[units.lagos._id] = { groups: false, contacts: true };
    const priya = resolve(state, world, 'contents', person(people.priya));
    expect(priya.source?.unit?.name).toBe('Lagos office');
    expect(priya.trace.map((step) => [step.unit?.name, step.hasSetting, step.applies])).toEqual([['Design team', false, false], ['Lagos office', true, true], ['Northwind Studio', true, false]]);
  });

  test('nested membership counts: Lagos office’s setting reaches Design’s people', () => {
    const state = seedState('board', world.groups);
    state.groups['profile-editing'].push({ group: gid('lagos'), value: { name: true, pron: true, photo: true, gender: false, pronouns: false, bday: false, intro: false, other: false, loc: false, disc: false } });
    expect(resolve(state, world, 'profile-editing', person(people.priya)).source?.group?.name).toBe('Lagos office');
  });

  test('guests have their own setting from the start, and Visibility has no groups', () => {
    const state = seedState('board', world.groups);
    expect(resolve(state, world, 'visibility', person(people.chidi)).value).toEqual({ mode: 'none', directory: null });
    expect(resolve(state, world, 'contents', person(people.chidi)).value).toEqual({ groups: false, contacts: false });
    expect(resolve(state, world, 'profile-editing', person(people.chidi)).source?.unit?.name).toBe('Guests');
  });

  test('the tree marks own settings and whose setting each unit follows; use-parent compares with the direct parent', () => {
    const state = seedState('board', world.groups);
    state.units['profile-editing'][units.design._id] = { ...state.units['profile-editing'][units.root._id]! };
    const nodes = unitNodes(state, world, 'profile-editing');
    expect(nodes.map((one) => [one.name, one.hasOwnSetting, one.source.unit?.name, one.parent?.name ?? null])).toEqual([
      ['Northwind Studio', true, 'Northwind Studio', null],
      ['Guests', true, 'Guests', 'Northwind Studio'],
      ['Lagos office', false, 'Northwind Studio', 'Northwind Studio'],
      ['Design team', true, 'Design team', 'Lagos office'],
    ]);
    const preview = inheritPreview(state, world, 'profile-editing', units.design._id);
    expect(preview.parent.name).toBe('Lagos office');
    expect(preview.changes).toEqual([]);
    expect(preview.hasChildren).toBe(false);
  });

  test('removing a group counts who it changes for, and the overview counts set groups only', () => {
    const state = seedState('board', world.groups);
    expect(removePreview(state, world, 'contents', gid('finance'))).toEqual({ memberCount: 1, changes: [{ field: 'contacts', from: false, to: true, count: 1 }] });
    state.groups.contents.push({ group: gid('design'), value: null });
    const overview = overviewOf(state, world);
    expect(overview.contents.setDifferentlyIn).toEqual({ units: [{ _id: units.guests._id, name: 'Guests' }], groupCount: 1 });
    expect(overview.customDirectoryCount).toBe(7);
  });

  test('a guest never gets the organisation’s value, even with no Guests row, and Guests always shows its own setting', () => {
    const state = seedState('board', world.groups);
    delete state.units.visibility[units.guests._id];
    delete state.units['profile-editing'][units.guests._id];
    expect(resolve(state, world, 'visibility', person(people.chidi)).value).toEqual({ mode: 'none', directory: null });
    expect(resolve(state, world, 'profile-editing', person(people.chidi)).source?.unit?.name).toBe('Guests');
    const guests = unitNodes(state, world, 'visibility').find((one) => one.isGuest)!;
    expect([guests.hasOwnSetting, guests.source.unit?.name]).toEqual([true, 'Guests']);
  });
});
