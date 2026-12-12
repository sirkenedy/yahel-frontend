import type { CustomDirectory, PolicyTraceStep, PolicyUnitNode, ProfileEditingValue } from '@yahel/api-client';
import { ApiError } from '@yahel/api-client';
import { describe, expect, it, vi } from 'vitest';
import { failureOf, loadFailureOf } from './failures';
import { isLeaving, resolvePending } from './guard';
import { directorySettingsMessages as m } from './messages';
import { overviewQuery, unitQuery } from './queries';
import { canUseParent, changedFields, directoryProblem, hasOwn, sourceName, willGetOwn, elsewhereText, findDirectories, findUnits, sameVisibility, saveStatus, switchChangeRows, toggled, traceRows, unitIntro, unitTag, visibilityIntro, visibilityWord } from './settings';
import { changedSharing, sharingChanges } from './sharing-page';

const root = { _id: 'u-root', name: 'Northwind Studio' };
const lagosRef = { _id: 'u-lagos', name: 'Lagos office' };
const node = (fields: Partial<PolicyUnitNode>): PolicyUnitNode => ({ _id: 'u', name: 'Unit', path: '/u', isRoot: false, isGuest: false, parent: root, hasOwnSetting: false, source: { type: 'organisation', unit: root, group: null }, ...fields });
const rootNode = node({ ...root, path: '/', isRoot: true, parent: null, hasOwnSetting: true });
const lagos = node({ ...lagosRef, path: '/lagos' });
const design = node({ _id: 'u-design', name: 'Design team', path: '/lagos/design', parent: lagosRef });
const profile = (...on: (keyof ProfileEditingValue)[]): ProfileEditingValue => ({ name: false, pron: false, photo: false, gender: false, pronouns: false, bday: false, intro: false, other: false, loc: false, disc: false, ...Object.fromEntries(on.map((key) => [key, true])) });

describe('tags and intros, as the UI words them', () => {
  it('marks the top level, a unit with its own setting against its direct parent, and a follower against its true source', () => {
    expect(unitTag(rootNode, 'Northwind Studio')).toEqual({ text: 'Top level', tone: 'info' });
    expect(unitTag({ ...design, hasOwnSetting: true, source: { type: 'unit', unit: { _id: 'u-design', name: 'Design team' }, group: null } }, 'Northwind Studio')).toEqual({ text: 'Different from Lagos office', tone: 'warning' });
    // Design team's parent is Lagos office, which itself follows Northwind Studio: "Same as" names where the value really comes from.
    expect(unitTag(design, 'Northwind Studio')).toEqual({ text: 'Same as Northwind Studio', tone: 'neutral' });
    expect(unitTag({ ...design, source: { type: 'unit', unit: lagosRef, group: null } }, 'Northwind Studio').text).toBe('Same as Lagos office');
  });

  it('says how each unit gets its setting, and that guests have their own', () => {
    expect(unitIntro('profile-editing', rootNode, 'Northwind Studio')).toBe('Everyone in Northwind Studio gets this, unless their unit or a group sets something different.');
    expect(unitIntro('profile-editing', lagos, 'Northwind Studio')).toBe('Follows Northwind Studio. Change anything and Lagos office gets its own setting.');
    expect(unitIntro('profile-editing', { ...lagos, hasOwnSetting: true }, 'Northwind Studio')).toBe('Lagos office has its own setting. Units inside it follow it.');
    expect(unitIntro('contents', node({ name: 'Guests', isGuest: true, hasOwnSetting: true }), 'Northwind Studio')).toBe('What guests can find in the directory. Nothing you set for Northwind Studio reaches them.');
    expect(visibilityIntro(node({ name: 'Guests', isGuest: true, hasOwnSetting: true }), 'Northwind Studio')).toBe('Guests start with their own setting: they can’t find anyone until you choose otherwise.');
    expect(visibilityIntro(design, 'Northwind Studio')).toBe('Follows Northwind Studio. Change it and Design team gets its own setting.');
  });
});

describe('drafts', () => {
  it('counts only switches that differ, and a switch turned back drops the draft', () => {
    const saved = profile('pron', 'bday', 'loc');
    const once = toggled(saved, null, 'other');
    expect(changedFields(saved, once)).toEqual(['other']);
    expect(toggled(saved, once, 'other')).toBeNull();
    expect(changedFields(saved, null)).toEqual([]);
  });

  it('says what the save bar waits on', () => {
    expect(saveStatus(1, 'Lagos office', false)).toBe('1 unsaved change · Lagos office will get its own setting');
    expect(saveStatus(3, null, false)).toBe('3 unsaved changes');
    expect(saveStatus(0, null, true)).toBe('Not set yet · save to apply it to members');
  });

  it('treats Visibility values as equal when only an unused directory differs', () => {
    expect(sameVisibility({ mode: 'all', directory: null }, { mode: 'all', directory: null })).toBe(true);
    expect(sameVisibility({ mode: 'custom', directory: 'd-1' }, { mode: 'custom', directory: 'd-2' })).toBe(false);
  });

  it('counts Sharing’s changed answers', () => {
    const saved = { contactSharing: false, addresses: 'all', contactsDirectory: 'people', externalApps: 'directory_and_basic_profile' } as const;
    expect(sharingChanges(saved, null)).toBe(0);
    expect(sharingChanges(saved, { ...saved, contactSharing: true, addresses: 'primary' })).toBe(2);
  });
});

describe('Why this applies', () => {
  const step = (fields: Partial<PolicyTraceStep>): PolicyTraceStep => ({ type: 'unit', unit: null, group: null, priority: null, hasSetting: false, applies: false, ...fields });

  it('walks the groups then the units, and says why each step won or lost', () => {
    const rows = traceRows(
      [
        step({ type: 'group', group: { _id: 'g-fin', name: 'Finance' }, priority: 1, hasSetting: true, applies: true }),
        step({ type: 'group', group: { _id: 'g-des', name: 'Design' }, priority: 2, hasSetting: true }),
        step({ unit: lagosRef }),
        step({ type: 'organisation', unit: root, hasSetting: true }),
      ],
      'u-lagos',
    );
    expect(rows.map((row) => [row.n, row.title, row.detail, row.applies])).toEqual([
      [1, 'Group: Finance', 'Priority 1, their highest group with a setting. Groups come before units.', true],
      [2, 'Group: Design', 'Also has a setting, but Finance is higher.', false],
      [3, 'Unit: Lagos office', 'No setting of its own. It follows the unit above.', false],
      [4, 'Northwind Studio', 'Has a setting, but a group wins.', false],
    ]);
    expect(rows.map((row) => [row.type, row.id])).toEqual([['group', 'g-fin'], ['group', 'g-des'], ['unit', 'u-lagos'], ['unit', 'u-root']]);
  });

  it('tells their own unit from the nearest one above', () => {
    expect(traceRows([step({ unit: lagosRef, hasSetting: true, applies: true }), step({ type: 'organisation', unit: root, hasSetting: true })], 'u-lagos').map((row) => row.detail)).toEqual(['Their own unit has its own setting.', 'Has a setting, but a unit nearer to them wins.']);
    expect(traceRows([step({ unit: lagosRef }), step({ type: 'organisation', unit: root, hasSetting: true, applies: true })], 'u-lagos')[1]?.detail).toBe('The nearest unit above them with a setting.');
  });
});

describe('what a change does', () => {
  it('words switch changes for profile editing and directory contents', () => {
    expect(switchChangeRows('profile-editing', [{ field: 'other', from: true, to: false }])).toEqual([{ label: 'Other personal details', from: 'Can change', to: 'Can’t change' }]);
    expect(switchChangeRows('contents', [{ field: 'contacts', from: false, to: true }])).toEqual([{ label: 'Shared contacts', from: 'Hidden', to: 'Shown' }]);
    expect(m.unset.change('Shared contacts', 1)).toBe('Shared contacts · 1 person');
    expect(m.unset.text('Finance', 1, true)).toBe('Finance comes off the priority list. Its 1 member gets their unit’s setting again, or the next group they’re in. This changes:');
    expect(m.unset.text('Design', 2, false)).toBe('Design comes off the priority list. Its 2 members get their unit’s setting again, or the next group they’re in. Nobody’s setting changes.');
  });

  it('words Visibility values, and the inherit question names the direct parent', () => {
    const directories = [{ _id: 'd-2', name: 'Client-facing teams' }];
    expect(visibilityWord({ mode: 'custom', directory: 'd-2' }, directories, 'Northwind Studio')).toBe('Directory: Client-facing teams');
    expect(visibilityWord({ mode: 'all', directory: null }, directories, 'Northwind Studio')).toBe('Everyone in Northwind Studio');
    expect(m.inherit.title('Lagos office', 'Design team')).toBe('Use Lagos office’s setting for Design team?');
    expect(m.inherit.text('Lagos office', 'Northwind Studio', true, true)).toBe('Lagos office will follow Northwind Studio again, and so will the units inside it. For people there, this changes:');
  });

  it('words the overview and the directory dialogs', () => {
    expect(elsewhereText([{ name: 'Guests' }], 1)).toBe('Guests, 1 group');
    expect(elsewhereText([], 0)).toBe('Nowhere else');
    expect(m.overview.profileList(['pron', 'bday', 'loc'])).toBe('Name pronunciation, birthday and work location');
    expect(m.remove.blockedText(['Design team'])).toBe('Design team uses it. Choose another setting for it first, then delete it.');
    expect(m.remove.blockedText(['Lagos office', 'Design team'])).toBe('Lagos office and Design team use it. Choose another setting for them first, then delete it.');
    expect(m.form.usedByWarning(['Lagos office', 'Design team'])).toBe('Used by Lagos office and Design team; this changes it for them too.');
  });
});

describe('searches and checks', () => {
  it('finds units by name with the path above them', () => {
    expect(findUnits([rootNode, lagos, design], 'des').map(({ unit, path }) => [unit.name, path])).toEqual([['Design team', 'Northwind Studio › Lagos office']]);
    expect(findUnits([rootNode, lagos, design], ' ')).toEqual([]);
  });

  const directory = (_id: string, name: string, groups: string[]): CustomDirectory => ({ _id, name, groups: groups.map((one) => ({ _id: one, name: one, email: `${one}@x.example` })), usedBy: [], createdAt: '', updatedAt: '' });
  const all = [directory('d-1', 'Leadership', ['Finance', 'Lagos office']), directory('d-2', 'Design studio', ['Design'])];

  it('finds directories by name or by a group in them', () => {
    expect(findDirectories(all, 'lagos').map((one) => one.name)).toEqual(['Leadership']);
    expect(findDirectories(all, 'STUDIO').map((one) => one.name)).toEqual(['Design studio']);
    expect(findDirectories(all, '')).toHaveLength(2);
  });

  it('says a directory form’s first problem, in order: the name, a group, then a taken name (case ignored)', () => {
    expect(directoryProblem({ id: null, name: ' ', groups: [] }, all)).toBe('Give the directory a name.');
    expect(directoryProblem({ id: null, name: 'Leaders', groups: [] }, all)).toBe('Add at least one group.');
    expect(directoryProblem({ id: null, name: 'leadership', groups: ['g'] }, all)).toBe('A directory with that name already exists.');
    expect(directoryProblem({ id: 'd-1', name: 'leadership', groups: ['g'] }, all)).toBeNull();
  });
});

describe('the unsaved-changes guard', () => {
  it('counts another page, unit, group, person or tab as leaving, but not the same place', () => {
    const here = { pathname: '/u/0/directory-settings/profile-editing', search: { tab: 'units', unit: 'u-lagos' } };
    expect(isLeaving(here, { ...here, search: { unit: 'u-lagos', tab: 'units' } })).toBe(false);
    expect(isLeaving(here, { ...here, search: { tab: 'units', unit: 'u-lagos', group: undefined } })).toBe(false);
    expect(isLeaving(here, { ...here, search: { tab: 'units', unit: 'u-design' } })).toBe(true);
    expect(isLeaving(here, { ...here, search: { tab: 'groups', unit: 'u-lagos' } })).toBe(true);
    expect(isLeaving(here, { pathname: '/u/0/directory-settings', search: {} })).toBe(true);
  });

  it('Keep editing holds a navigation back; Discard clears the draft first, then lets it go or runs the action', () => {
    const order: string[] = [];
    const handlers = { clearDraft: () => order.push('clear'), proceed: () => order.push('proceed'), reset: () => order.push('reset') };
    resolvePending({ kind: 'navigation' }, 'keep', handlers);
    resolvePending({ kind: 'navigation' }, 'discard', handlers);
    const run = vi.fn(() => order.push('run'));
    resolvePending({ kind: 'action', run }, 'keep', handlers);
    resolvePending({ kind: 'action', run }, 'discard', handlers);
    resolvePending(null, 'discard', handlers);
    expect(order).toEqual(['reset', 'clear', 'proceed', 'clear', 'run']);
  });
});

describe('queries', () => {
  it('keys every read by the workspace and the setting, so one workspace never answers for another', () => {
    const session = { admin: {} } as Parameters<typeof overviewQuery>[0];
    expect(overviewQuery(session, 't-1').queryKey).toEqual(['directory-settings', 't-1', 'overview']);
    expect(unitQuery(session, 't-2', 'visibility', 'u-lagos').queryKey).toEqual(['directory-settings', 't-2', 'visibility', 'unit', 'u-lagos']);
  });

  it('reads a setting’s whole priority list, page after page', async () => {
    const { groupsQuery } = await import('./queries');
    const groups = vi.fn().mockResolvedValueOnce({ items: [{ priority: 1 }], meta: { nextPage: 2 } }).mockResolvedValueOnce({ items: [{ priority: 2 }], meta: { nextPage: null } });
    const session = { admin: { tenants: { directorySettings: { setting: () => ({ groups }) } } } } as unknown as Parameters<typeof groupsQuery>[0];
    const read = groupsQuery(session, 't-1', 'contents').queryFn as () => Promise<unknown[]>;
    expect(await read()).toEqual([{ priority: 1 }, { priority: 2 }]);
    expect(groups.mock.calls.map(([query]) => query)).toEqual([{ page: 1, limit: 100 }, { page: 2, limit: 100 }]);
  });
});

describe('failures, in plain words', () => {
  const refusal = (status: number, code: string, details: Record<string, unknown> = {}) => new ApiError({ status, code, message: `Server said: ${code}`, details });

  it('words each refusal the backend sends, and never shows the server’s own words', () => {
    expect(failureOf(refusal(404, 'RESOURCE_NOT_FOUND'))).toBe('That isn’t there any more. It may have been removed. Reload and try again.');
    expect(failureOf(refusal(409, 'DIRECTORY_NAME_TAKEN'))).toBe('A directory with that name already exists.');
    expect(failureOf(refusal(409, 'DIRECTORY_LIMIT_REACHED', { limit: 100 }))).toBe('You have 100 directories, the most an organisation can have. Delete one you don’t use first.');
    expect(failureOf(refusal(422, 'GROUP_NOT_SECURITY'))).toBe('Only security groups can have a setting. Make it a security group first.');
    expect(failureOf(refusal(409, 'POLICY_ORDER_MISMATCH'))).toBe('Someone else changed the order meanwhile. This is the order now; move the group again.');
    expect(failureOf(refusal(422, 'POLICY_VALUE_INVALID'))).toBe('That didn’t work. Check what you chose and try again.');
    expect(failureOf(refusal(403, 'MFA_REQUIRED'))).toBe('This change needs your second step. Sign in again with your second step, then try again.');
    expect(failureOf(refusal(0, 'NETWORK_ERROR'))).toBe('You’re offline. Check your connection and try again.');
    expect(failureOf(refusal(500, 'SOMETHING_ODD'))).toBe('Something went wrong. Try again.');
    expect(failureOf(new Error('boom'))).toBe('Something went wrong. Try again.');
  });

  it('gives connection advice for a page that didn’t load only when it was the connection', () => {
    expect(loadFailureOf(refusal(0, 'NETWORK_ERROR'))).toBe(m.failedLoad);
    expect(loadFailureOf(undefined, refusal(403, 'FORBIDDEN'))).toBe('You can’t change this. Only admins can.');
    expect(loadFailureOf(refusal(500, 'SOMETHING_ODD'))).toBe(m.failedLoad);
  });

  it('saves only the Sharing answers that changed', () => {
    const saved = { contactSharing: false, addresses: 'all', contactsDirectory: 'people', externalApps: 'directory_and_basic_profile' } as const;
    expect(changedSharing(saved, { ...saved, contactSharing: true })).toEqual({ contactSharing: true });
  });
});

describe('the Guests unit always has its own setting', () => {
  const guests = node({ _id: 'u-guests', name: 'Guests', path: '/guests', isGuest: true, hasOwnSetting: false });

  it('never offers Use the parent’s setting on Guests or the top level, only on a unit with its own setting', () => {
    expect(canUseParent({ ...guests, hasOwnSetting: true })).toBe(false);
    expect(canUseParent(guests)).toBe(false);
    expect(canUseParent(rootNode)).toBe(false);
    expect(canUseParent({ ...lagos, hasOwnSetting: true })).toBe(true);
    expect(canUseParent(lagos)).toBe(false);
  });

  it('shows Guests as having its own setting, never "Same as", and never says saving gives it one', () => {
    expect(hasOwn(guests)).toBe(true);
    expect(unitTag(guests, 'Northwind Studio')).toEqual({ text: 'Different from Northwind Studio', tone: 'warning' });
    expect(willGetOwn(guests)).toBe(false);
    expect(willGetOwn(lagos)).toBe(true);
    expect(unitIntro('profile-editing', guests, 'Northwind Studio')).toBe('Guests always have their own setting. Nothing you set for Northwind Studio reaches them.');
    expect(visibilityIntro(guests, 'Northwind Studio')).toBe('Guests start with their own setting: they can’t find anyone until you choose otherwise.');
  });

  it('words the backend’s refusal to make Guests follow another unit', () => {
    expect(failureOf(new ApiError({ status: 422, code: 'POLICY_GUEST_UNIT_FIXED', message: 'x' }))).toBe('Guests always have their own setting, so they can’t follow another unit’s.');
  });
});

describe('a guest’s default, as the backend reports it', () => {
  const step = (fields: Partial<PolicyTraceStep>): PolicyTraceStep => ({ type: 'unit', unit: null, group: null, priority: null, hasSetting: false, applies: false, ...fields });

  it('words the guest default as the source and as the deciding step, with nothing to open', () => {
    const rows = traceRows([step({ unit: { _id: 'u-guests', name: 'Guests' } }), step({ type: 'default', hasSetting: true, applies: true })], 'u-guests', true);
    expect(rows.map((row) => [row.title, row.detail, row.applies, row.isDefault ?? false])).toEqual([
      ['Unit: Guests', 'No setting stored yet. Guests never follow the organisation.', false, false],
      ['Guest default', 'Guests get this until the Guests unit has its own setting.', true, true],
    ]);
    expect(sourceName({ type: 'default', unit: null, group: null }, 'Northwind Studio', true)).toBe('the guest default');
    expect(sourceName({ type: 'default', unit: null, group: null }, 'Northwind Studio')).toBe('the default');
    expect(sourceName({ type: 'organisation', unit: root, group: null }, 'Northwind Studio')).toBe('Northwind Studio');
  });

  it('says guests can’t find anyone only while their Visibility is No one', () => {
    const guests = node({ _id: 'u-guests', name: 'Guests', path: '/guests', isGuest: true, hasOwnSetting: true });
    expect(visibilityIntro(guests, 'Northwind Studio', 'none')).toBe('Guests start with their own setting: they can’t find anyone until you choose otherwise.');
    expect(visibilityIntro(guests, 'Northwind Studio', 'all')).toBe('Guests always have their own setting. Nothing you set for Northwind Studio reaches them.');
  });
});

