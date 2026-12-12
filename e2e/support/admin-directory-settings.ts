import type { Page, Route } from '@playwright/test';
import type { ContentsValue, CustomDirectory, DirectorySettingKey, DirectorySettingValues, DirectorySettingsOverview, DirectorySharing, PolicyGroup, PolicyTraceStep, PolicyUnitMark, PolicyUnitRef, PolicyUserSetting, ProfileEditingValue, Schemas, VisibilityValue, WorkspaceMemberDetails, WorkspaceUnit } from '../../packages/api-client/src/types';
import { boardGroups, groups as groupFixtures, northwind, units as unitFixtures } from './admin-console-fixtures';
import { requestId } from './api';

/**
 * Stands in for the backend plan's Directory settings routes (`/v1/admin/directory-settings/*`), worked out the way
 * the policies engine will: only explicit settings are stored (the organisation's and the Guests unit's are seeded),
 * and a person's setting is their highest-priority security group that has one (nested groups count), else their own
 * unit's, else the nearest unit above with one. Groups added but not saved ("Not set yet") are skipped. Three
 * organisations: the boards' (the prototype's seed), a bank of 30 units, 25 groups and 100 directories, and one with
 * no custom directories yet.
 */
export type DirectorySettingsDataset = 'board' | 'bank' | 'empty';

export interface DirectorySettingsOptions {
  directorySettings?: DirectorySettingsDataset;
}

type Group = Schemas['GroupResponseDto'];
type SwitchKey = Exclude<DirectorySettingKey, 'visibility'>;
type Value = DirectorySettingValues[DirectorySettingKey];

/** The organisation the engine reads: its units, its people and who is in each group (nested groups resolved). */
export interface PolicyWorld {
  units: readonly Pick<WorkspaceUnit, '_id' | 'name' | 'parentId' | 'isGuest'>[];
  members: readonly Pick<WorkspaceMemberDetails, '_id' | 'globalIdentityId' | 'status' | 'ouPath' | 'person'>[];
  groups: readonly Pick<Group, '_id' | 'name' | 'email' | 'labels'>[];
  /** The global ids of everyone in a group, directly or through the groups inside it. */
  peopleIn: (groupId: string) => ReadonlySet<string>;
  /** The unit a person is in, by their unit path. */
  unitOfPath: (path: string) => string | null;
}

interface StoredDirectory {
  _id: string;
  name: string;
  groups: string[];
  createdAt: string;
  updatedAt: string;
}

/** What the engine stores: Sharing, each setting's own rows by unit, each setting's group list, and the directories. */
export interface PolicyState {
  sharing: DirectorySharing;
  units: { [Key in DirectorySettingKey]: Record<string, DirectorySettingValues[Key]> };
  groups: { [Key in SwitchKey]: { group: string; value: DirectorySettingValues[Key] | null }[] };
  directories: StoredDirectory[];
  made: number;
}

const at = '2026-12-11T09:00:00.000Z';
const id = (prefix: string, n: number) => `${prefix}${String(n).padStart(24 - prefix.length, '0')}`;
const profile = (...on: (keyof ProfileEditingValue)[]): ProfileEditingValue => ({ name: false, pron: false, photo: false, gender: false, pronouns: false, bday: false, intro: false, other: false, loc: false, disc: false, ...Object.fromEntries(on.map((key) => [key, true])) });
const groupIds = Object.fromEntries(groupFixtures.map((one) => [one.emailLocalPart, one._id])) as Record<'everyone' | 'lagos' | 'design' | 'support' | 'finance', string>;

/** The registry's defaults, as the plan sets them. */
export const defaults = {
  sharing: { contactSharing: false, addresses: 'all', contactsDirectory: 'people', externalApps: 'directory_and_basic_profile' } satisfies DirectorySharing,
  profile: profile('pron', 'bday', 'loc'),
  guestsProfile: profile('name', 'pron'),
  contents: { groups: true, contacts: true } satisfies ContentsValue,
  guestsContents: { groups: false, contacts: false } satisfies ContentsValue,
  visibility: { mode: 'all', directory: null } satisfies VisibilityValue,
  guestsVisibility: { mode: 'none', directory: null } satisfies VisibilityValue,
};

// --- the organisations ---
/** The bank's 26 extra units, so Applies to has a long tree: offices with teams inside them. */
const bankUnitNames: [string, string | null][] = [
  ['Abuja office', null], ['Accra office', null], ['Nairobi office', null], ['London office', null],
  ['Engineering', 'lagos'], ['Sales', 'lagos'], ['Marketing', 'lagos'], ['Operations', 'lagos'],
  ['Policy', 'Abuja office'], ['Partnerships', 'Abuja office'], ['Field team', 'Abuja office'],
  ['Product', 'Accra office'], ['Research', 'Accra office'], ['Support desk', 'Accra office'],
  ['Data', 'Nairobi office'], ['Platform', 'Nairobi office'], ['Security', 'Nairobi office'],
  ['Brand', 'design'], ['Illustration', 'design'], ['Motion', 'design'],
  ['Legal', 'London office'], ['Finance office', 'London office'], ['People team', 'London office'],
  ['Frontend', 'Engineering'], ['Backend', 'Engineering'], ['Mobile', 'Engineering'],
];

/** The bank's units: the board's four and 26 more, 30 in all. */
export function directoryBankUnits(): WorkspaceUnit[] {
  const out: WorkspaceUnit[] = Object.values(unitFixtures).map((one) => ({ ...one }));
  const byName = new Map(out.map((one) => [one.name, one]));
  const keyed: Record<string, WorkspaceUnit> = { lagos: unitFixtures.lagos, design: unitFixtures.design };
  bankUnitNames.forEach(([name, parent], index) => {
    const above = parent ? (keyed[parent] ?? byName.get(parent))! : unitFixtures.root;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const made: WorkspaceUnit = { _id: id('64f0000000000000000009', index + 1), tenantId: northwind.tenantId, name, path: `${above.path === '/' ? '' : above.path}/${slug}`, parentId: above._id, isGuest: false, memberCount: 0 };
    out.push(made);
    byName.set(name, made);
  });
  return out;
}

const bankGroupNames = ['Leadership', 'Engineering leads', 'Sales team', 'Marketing', 'Operations', 'Policy', 'Partnerships', 'Product', 'Research', 'Data', 'Platform', 'Legal', 'People team', 'Brand', 'Field team', 'Mobile', 'Frontend', 'Backend', 'Abuja staff', 'Accra staff'];

/**
 * The groups Directory settings works with. Finance, Design and Lagos office are security groups (Design is drawn as
 * one from board 09 on); Support can't be one, as it has outside members; Everyone isn't one, so "Make it one" can be
 * tried on it. The bank adds 20 security groups, 25 in all.
 */
export function directoryGroups(dataset: DirectorySettingsDataset): Group[] {
  const board = boardGroups.map((one) => (one.emailLocalPart === 'design' || one.emailLocalPart === 'lagos' ? { ...one, labels: ['mailing', 'security'] as Group['labels'] } : one));
  if (dataset !== 'bank') return board;
  return [
    ...board,
    ...bankGroupNames.map((name, index) => {
      const local = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return { ...board[2]!, _id: id('64f000000000000000000b', index + 1), name, email: `${local}@${northwind.domain}`, emailLocalPart: local, description: `${name} at Northwind Studio.`, labels: ['mailing', 'security'] as Group['labels'] };
    }),
  ];
}

/** The seven directories the boards list, made of security groups only. */
const boardDirectories = (): StoredDirectory[] =>
  (
    [
      ['Leadership', [groupIds.finance, groupIds.lagos]],
      ['Client-facing teams', [groupIds.design, groupIds.lagos]],
      ['Back office', [groupIds.finance]],
      ['Lagos office staff', [groupIds.lagos]],
      ['Studio leads', [groupIds.design, groupIds.finance]],
      ['Design studio', [groupIds.design]],
      ['Finance team', [groupIds.finance]],
    ] as const
  ).map(([name, groups], index) => ({ _id: id('64f00000000000000000c', index + 1), name, groups: [...groups], createdAt: at, updatedAt: at }));

/** The bank's 100 directories, the most an organisation can have. */
function bankDirectories(groups: readonly Group[]): StoredDirectory[] {
  const security = groups.filter((one) => one.labels.includes('security'));
  const out = boardDirectories();
  for (let n = out.length + 1; out.length < 100; n += 1) {
    const first = security[n % security.length]!;
    const second = security[(n * 7) % security.length]!;
    out.push({ _id: id('64f00000000000000000c', n), name: `${first.name} ${n}`, groups: [...new Set([first._id, second._id])], createdAt: at, updatedAt: at });
  }
  return out;
}

const states = new WeakMap<object, PolicyState>();

/** The mock's state for a page, made on first use. Exported so a test can read what the server holds. */
export function directoryStateOf(page: object, options: DirectorySettingsOptions, groups: readonly Group[] = directoryGroups(options.directorySettings ?? 'board')): PolicyState {
  let state = states.get(page);
  if (!state) {
    const dataset = options.directorySettings ?? 'board';
    state = seedState(dataset, groups);
    states.set(page, state);
  }
  return state;
}

/** A fresh organisation's settings: the organisation's and the Guests unit's rows, Finance on both group lists, and the directories. */
export function seedState(dataset: DirectorySettingsDataset, groups: readonly Group[]): PolicyState {
  const root = unitFixtures.root._id;
  const guests = unitFixtures.guests._id;
  return {
    sharing: { ...defaults.sharing },
    units: {
      'profile-editing': { [root]: { ...defaults.profile }, [guests]: { ...defaults.guestsProfile } },
      contents: { [root]: { ...defaults.contents }, [guests]: { ...defaults.guestsContents } },
      visibility: { [root]: { ...defaults.visibility }, [guests]: { ...defaults.guestsVisibility } },
    },
    groups: {
      'profile-editing': [{ group: groupIds.finance, value: profile('pron', 'bday', 'loc', 'other') }],
      contents: [{ group: groupIds.finance, value: { groups: true, contacts: false } }],
    },
    directories: dataset === 'empty' ? [] : dataset === 'bank' ? bankDirectories(groups) : boardDirectories(),
    made: 0,
  };
}

// --- the engine ---
const nameOf = (world: PolicyWorld, unitId: string) => world.units.find((one) => one._id === unitId)?.name ?? '';
const ref = (world: PolicyWorld, unitId: string): PolicyUnitRef => ({ unitId, name: nameOf(world, unitId) });
const rootOf = (world: PolicyWorld) => world.units.find((one) => !one.parentId)!._id;

/** A unit, then each unit above it up to the organisation: the order a unit's setting is looked for. */
export function chainOf(world: PolicyWorld, unitId: string) {
  const chain: string[] = [];
  for (let at: string | null | undefined = unitId; at && !chain.includes(at); at = world.units.find((one) => one._id === at)?.parentId) chain.push(at);
  return chain;
}

/** The nearest unit, from this one up, that has its own setting; the organisation always has one. */
export function sourceOf(state: PolicyState, world: PolicyWorld, key: DirectorySettingKey, unitId: string) {
  const rows = state.units[key] as Record<string, Value>;
  const source = chainOf(world, unitId).find((one) => rows[one]) ?? rootOf(world);
  return { source, value: rows[source] ?? (rows[rootOf(world)] as Value) };
}

/** Every unit, top-down: whether it has its own setting, whose it follows, and its direct parent. */
export function unitMarks(state: PolicyState, world: PolicyWorld, key: DirectorySettingKey): PolicyUnitMark[] {
  const out: PolicyUnitMark[] = [];
  const rows = state.units[key] as Record<string, Value>;
  const walk = (unitId: string) => {
    const unit = world.units.find((one) => one._id === unitId)!;
    out.push({ unitId, parentId: unit.parentId, name: unit.name, isGuest: unit.isGuest, ownSetting: Boolean(rows[unitId]), source: ref(world, sourceOf(state, world, key, unitId).source), parent: unit.parentId ? ref(world, unit.parentId) : null });
    for (const child of world.units.filter((one) => one.parentId === unitId)) walk(child._id);
  };
  walk(rootOf(world));
  return out;
}

interface Person {
  globalIdentityId: string;
  unitId: string;
}

/** What one person gets, and the steps that decide it: their set groups in priority order, then their unit chain. */
export function resolve(state: PolicyState, world: PolicyWorld, key: DirectorySettingKey, person: Person, groupList?: readonly { group: string; value: Value | null }[]) {
  const trace: PolicyTraceStep[] = [];
  let value: Value | null = null;
  let source: { type: 'group' | 'unit'; id: string } | null = null;
  if (key !== 'visibility') {
    const list = (groupList ?? state.groups[key]) as { group: string; value: Value | null }[];
    list.forEach((row, index) => {
      if (!row.value || !world.peopleIn(row.group).has(person.globalIdentityId)) return;
      const applies = !value;
      if (applies) {
        value = row.value;
        source = { type: 'group', id: row.group };
      }
      trace.push({ type: 'group', id: row.group, name: world.groups.find((one) => one._id === row.group)?.name ?? '', isSet: true, applies, priority: index + 1, isOwnUnit: false, isTop: false });
    });
  }
  const rows = state.units[key] as Record<string, Value>;
  for (const unitId of chainOf(world, person.unitId)) {
    const isSet = Boolean(rows[unitId]);
    const applies = !value && isSet;
    if (applies) {
      value = rows[unitId]!;
      source = { type: 'unit', id: unitId };
    }
    trace.push({ type: 'unit', id: unitId, name: nameOf(world, unitId), isSet, applies, priority: null, isOwnUnit: unitId === person.unitId, isTop: !world.units.find((one) => one._id === unitId)?.parentId });
  }
  const found = source as { type: 'group' | 'unit'; id: string } | null;
  return { value: value as Value | null, source: found, trace };
}

const fieldsOf = (a: Value, b: Value) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((field) => !(field === 'directory' && (a as VisibilityValue).mode !== 'custom' && (b as VisibilityValue).mode !== 'custom'));
/** The fields whose values differ, with each side. */
export const diff = (from: Value, to: Value) =>
  fieldsOf(from, to)
    .map((field) => ({ field, from: (from as unknown as Record<string, unknown>)[field] ?? null, to: (to as unknown as Record<string, unknown>)[field] ?? null }))
    .filter((change) => change.from !== change.to);

/** "Use the parent's setting": what the unit would get from its direct parent, and what that changes. */
export function inheritPreview(state: PolicyState, world: PolicyWorld, key: DirectorySettingKey, unitId: string) {
  const unit = world.units.find((one) => one._id === unitId)!;
  const own = (state.units[key] as Record<string, Value>)[unitId] ?? sourceOf(state, world, key, unitId).value;
  const to = sourceOf(state, world, key, unit.parentId!).value;
  const rows = state.units[key] as Record<string, Value>;
  let subUnitCount = 0;
  const count = (at: string) => world.units.filter((one) => one.parentId === at && !rows[one._id]).forEach((one) => ((subUnitCount += 1), count(one._id)));
  count(unitId);
  return { parent: ref(world, unit.parentId!), value: to, changes: diff(own, to), subUnitCount };
}

const peopleOf = (world: PolicyWorld): Person[] =>
  world.members.filter((one) => one.status !== 'removed').flatMap((one) => {
    const unitId = world.unitOfPath(one.ouPath ?? '/');
    return unitId ? [{ globalIdentityId: one.globalIdentityId, unitId }] : [];
  });

/** "Remove setting": how many people are in the group, and per field how many would get something else without it. */
export function removePreview(state: PolicyState, world: PolicyWorld, key: SwitchKey, groupId: string) {
  const inGroup = peopleOf(world).filter((person) => world.peopleIn(groupId).has(person.globalIdentityId));
  const after = (state.groups[key] as { group: string; value: Value | null }[]).filter((row) => row.group !== groupId);
  const counts = new Map<string, { field: string; from: unknown; to: unknown; people: number }>();
  for (const person of inGroup) {
    const before = resolve(state, world, key, person).value!;
    const then = resolve(state, world, key, person, after).value!;
    for (const change of diff(before, then)) {
      const k = `${change.field}:${String(change.from)}`;
      const row = counts.get(k) ?? { ...change, people: 0 };
      row.people += 1;
      counts.set(k, row);
    }
  }
  return { memberCount: inGroup.length, changes: [...counts.values()] };
}

/** The overview: Sharing, each setting's top-level value and where else it is set. */
export function overviewOf(state: PolicyState, world: PolicyWorld): DirectorySettingsOverview {
  const root = rootOf(world);
  const elsewhere = (key: DirectorySettingKey) => ({
    units: world.units.filter((one) => one._id !== root && (state.units[key] as Record<string, Value>)[one._id]).map((one) => ref(world, one._id)),
    groupCount: key === 'visibility' ? 0 : state.groups[key].filter((row) => row.value).length,
  });
  return {
    sharing: state.sharing,
    profileEditing: { value: state.units['profile-editing'][root]!, setDifferentlyIn: elsewhere('profile-editing') },
    visibility: { value: state.units.visibility[root]!, setDifferentlyIn: elsewhere('visibility') },
    contents: { value: state.units.contents[root]!, setDifferentlyIn: elsewhere('contents') },
    customDirectoryCount: state.directories.length,
  };
}

/** A directory as the server answers: its groups named, and the units whose saved Visibility uses it. */
export function directoryShown(state: PolicyState, world: PolicyWorld, stored: StoredDirectory): CustomDirectory {
  return {
    ...stored,
    groups: stored.groups.flatMap((groupId) => {
      const group = world.groups.find((one) => one._id === groupId);
      return group ? [{ _id: group._id, name: group.name, email: group.email }] : [];
    }),
    usedBy: Object.entries(state.units.visibility)
      .filter(([, value]) => value.mode === 'custom' && value.directory === stored._id)
      .map(([unitId]) => ref(world, unitId)),
  };
}

/** The 100-directory cap, as Google sets it. */
export const DIRECTORY_LIMIT = 100;

const isProfile = (value: unknown): value is ProfileEditingValue => typeof value === 'object' && value !== null && Object.keys(defaults.profile).every((key) => typeof (value as Record<string, unknown>)[key] === 'boolean');
const isContents = (value: unknown): value is ContentsValue => typeof value === 'object' && value !== null && typeof (value as ContentsValue).groups === 'boolean' && typeof (value as ContentsValue).contacts === 'boolean';
const isVisibility = (value: unknown, state: PolicyState): value is VisibilityValue => {
  const v = value as VisibilityValue;
  if (typeof v !== 'object' || v === null || !['none', 'all', 'custom'].includes(v.mode)) return false;
  return v.mode !== 'custom' || state.directories.some((one) => one._id === v.directory);
};
/** The registry's check of a value against its setting's schema. */
export const validValue = (state: PolicyState, key: DirectorySettingKey, value: unknown) => (key === 'profile-editing' ? isProfile(value) : key === 'contents' ? isContents(value) : isVisibility(value, state));

// --- the routes ---
const ok = (route: Route, data: unknown, meta: Record<string, unknown> = {}, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data, meta: { requestId, ...meta } }) });
const fail = (route: Route, status: number, code: string, meta: Record<string, unknown> = {}) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code, message: `Server said: ${code}` }, meta: { ...meta, requestId } }) });

const settingKeys: readonly DirectorySettingKey[] = ['profile-editing', 'visibility', 'contents'];
const isSecurity = (group: Pick<Group, 'labels'> | undefined) => Boolean(group?.labels.includes('security'));

export async function mockDirectorySettings(page: Page, options: DirectorySettingsOptions, world: () => PolicyWorld, groups: () => Group[], record: (call: { method: string; path: string; body: unknown }) => void) {
  await page.route(/\/api\/v1\/admin\/directory-settings(\/|$|\?)/, async (route) => {
    const request = route.request();
    if (request.headers()['x-yahel-client'] !== 'web') return route.fallback();
    if (!request.headers()['authorization']?.startsWith('Bearer ')) return fail(route, 401, 'SESSION_EXPIRED');
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1\/admin\/directory-settings/, '');
    const method = request.method();
    const body = (method === 'GET' || method === 'DELETE' ? null : (request.postDataJSON() ?? null)) as Record<string, unknown> | null;
    record({ method, path: `/v1/admin/directory-settings${path}`, body });
    const w = world();
    const state = directoryStateOf(page, options, groups());
    const parts = path.split('/').filter(Boolean);

    if (!parts.length && method === 'GET') return ok(route, overviewOf(state, w));
    if (parts[0] === 'sharing' && parts.length === 1 && method === 'PATCH') {
      const allowed = { addresses: ['all', 'aliases', 'primary', 'own_domain'], contactsDirectory: ['people', 'shared_contacts', 'people_and_shared_contacts'], externalApps: ['basic_profile', 'directory_and_basic_profile'] } as Record<string, string[]>;
      for (const [key, value] of Object.entries(body ?? {})) {
        if (key === 'contactSharing' ? typeof value !== 'boolean' : !allowed[key]?.includes(value as string)) return fail(route, 400, 'VALIDATION_ERROR');
      }
      Object.assign(state.sharing, body);
      return ok(route, state.sharing);
    }

    // --- custom directories ---
    if (parts[0] === 'custom-directories') {
      const directoryId = parts[1];
      if (!directoryId && method === 'GET') {
        const search = url.searchParams.get('search')?.trim().toLowerCase();
        const shown = state.directories.map((one) => directoryShown(state, w, one)).filter((one) => !search || [one.name, ...one.groups.map((group) => group.name)].join(' ').toLowerCase().includes(search));
        shown.sort((a, b) => a.name.localeCompare(b.name) * (url.searchParams.get('order') === 'DESC' ? -1 : 1));
        const limit = Math.min(100, Number(url.searchParams.get('limit') ?? 20));
        const pageNo = Math.max(1, Number(url.searchParams.get('page') ?? 1));
        const totalPages = Math.max(1, Math.ceil(shown.length / limit));
        return ok(route, shown.slice((pageNo - 1) * limit, pageNo * limit), { page: pageNo, limit, total: shown.length, totalPages, nextPage: pageNo < totalPages ? pageNo + 1 : null, previousPage: pageNo > 1 ? pageNo - 1 : null });
      }
      const checkBody = (input: Record<string, unknown> | null, existing: StoredDirectory | null): { refused: readonly [number, string] } | { refused: null; name: string; groups: string[] } => {
        const name = typeof input?.name === 'string' ? input.name.trim() : existing?.name;
        const groupList = Array.isArray(input?.groups) ? (input.groups as string[]) : existing?.groups;
        if (!name || name.length > 30 || !groupList?.length) return { refused: [400, 'VALIDATION_ERROR'] as const };
        if (state.directories.some((one) => one._id !== existing?._id && one.name.toLowerCase() === name.toLowerCase())) return { refused: [409, 'DIRECTORY_NAME_TAKEN'] as const };
        if (groupList.some((groupId) => !isSecurity(w.groups.find((one) => one._id === groupId)))) return { refused: [422, 'GROUP_NOT_SECURITY'] as const };
        return { refused: null, name, groups: [...new Set(groupList)] };
      };
      if (!directoryId && method === 'POST') {
        if (state.directories.length >= DIRECTORY_LIMIT) return fail(route, 409, 'DIRECTORY_LIMIT_REACHED', { limit: DIRECTORY_LIMIT });
        const checked = checkBody(body, null);
        if (checked.refused) return fail(route, checked.refused[0], checked.refused[1]);
        const made: StoredDirectory = { _id: id('64f00000000000000000d', ++state.made), name: checked.name, groups: checked.groups, createdAt: at, updatedAt: at };
        state.directories.push(made);
        return ok(route, directoryShown(state, w, made), {}, 201);
      }
      const stored = state.directories.find((one) => one._id === directoryId);
      if (!stored) return fail(route, 404, 'DIRECTORY_NOT_FOUND');
      if (method === 'PATCH') {
        const checked = checkBody(body, stored);
        if (checked.refused) return fail(route, checked.refused[0], checked.refused[1]);
        Object.assign(stored, { name: checked.name, groups: checked.groups, updatedAt: at });
        return ok(route, directoryShown(state, w, stored));
      }
      if (method === 'DELETE') {
        const users = directoryShown(state, w, stored).usedBy;
        if (users.length) return fail(route, 409, 'DIRECTORY_IN_USE', { units: users });
        state.directories.splice(state.directories.indexOf(stored), 1);
        return route.fulfill({ status: 204 });
      }
      return fail(route, 404, 'NOT_FOUND');
    }

    // --- one setting ---
    const key = parts[0] as DirectorySettingKey;
    if (!settingKeys.includes(key)) return fail(route, 404, 'NOT_FOUND');
    const [, kind, target, extra] = parts;
    const rows = state.units[key] as Record<string, Value>;
    if (kind === 'units') {
      if (!target && method === 'GET') return ok(route, unitMarks(state, w, key));
      const unit = w.units.find((one) => one._id === target);
      if (!unit) return fail(route, 404, 'OU_NOT_FOUND');
      const shown = () => ({ ...unitMarks(state, w, key).find((one) => one.unitId === unit._id)!, value: sourceOf(state, w, key, unit._id).value });
      if (!extra && method === 'GET') return ok(route, shown());
      if (extra === 'inherit-preview' && method === 'GET') {
        if (!unit.parentId) return fail(route, 422, 'POLICY_SCOPE_INVALID');
        return ok(route, inheritPreview(state, w, key, unit._id));
      }
      if (!extra && method === 'PUT') {
        if (!validValue(state, key, body?.value)) return fail(route, 400, 'VALIDATION_ERROR');
        rows[unit._id] = body!.value as Value;
        return ok(route, shown());
      }
      if (!extra && method === 'DELETE') {
        if (!unit.parentId) return fail(route, 422, 'POLICY_SCOPE_INVALID');
        delete rows[unit._id];
        return ok(route, shown());
      }
      return fail(route, 404, 'NOT_FOUND');
    }
    if (kind === 'users' && target && method === 'GET') {
      const member = w.members.find((one) => one._id === target && one.status !== 'removed');
      if (!member) return fail(route, 404, 'MEMBER_NOT_FOUND');
      const unitId = w.unitOfPath(member.ouPath ?? '/') ?? rootOf(w);
      const found = resolve(state, w, key, { globalIdentityId: member.globalIdentityId, unitId });
      const sourceName = found.source?.type === 'group' ? (w.groups.find((one) => one._id === found.source!.id)?.name ?? '') : nameOf(w, found.source?.id ?? rootOf(w));
      const answer: PolicyUserSetting<DirectorySettingKey> = {
        member: { memberId: member._id, displayName: member.person?.displayName ?? '', firstName: member.person?.firstName ?? null, email: member.person?.email ?? '', unit: ref(w, unitId) },
        value: found.value!,
        source: { type: found.source?.type ?? 'unit', id: found.source?.id ?? rootOf(w), name: sourceName },
        trace: found.trace,
      };
      return ok(route, answer);
    }
    if (kind === 'groups' && key !== 'visibility') {
      const list = state.groups[key] as { group: string; value: Value | null }[];
      const shownList = (): PolicyGroup<DirectorySettingKey>[] =>
        list.flatMap((row, index) => {
          const group = w.groups.find((one) => one._id === row.group);
          return group ? [{ group: { _id: group._id, name: group.name, email: group.email }, priority: index + 1, isSet: Boolean(row.value), value: row.value }] : [];
        });
      if (!target && method === 'GET') return ok(route, shownList());
      if (!target && method === 'POST') {
        const group = w.groups.find((one) => one._id === body?.group);
        if (!group) return fail(route, 404, 'GROUP_NOT_FOUND');
        if (!isSecurity(group)) return fail(route, 422, 'GROUP_NOT_SECURITY');
        if (!list.some((row) => row.group === group._id)) list.push({ group: group._id, value: null });
        return ok(route, shownList().find((one) => one.group._id === group._id), {}, 201);
      }
      if (target === 'order' && method === 'PUT') {
        const order = (body?.groups ?? []) as string[];
        if (order.length !== list.length || !list.every((row) => order.includes(row.group))) return fail(route, 400, 'VALIDATION_ERROR');
        list.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
        return ok(route, shownList());
      }
      const row = list.find((one) => one.group === target);
      if (!row) return fail(route, 404, 'GROUP_NOT_FOUND');
      if (!extra && method === 'PUT') {
        if (!validValue(state, key, body?.value)) return fail(route, 400, 'VALIDATION_ERROR');
        row.value = body!.value as Value;
        return ok(route, shownList().find((one) => one.group._id === row.group));
      }
      if (extra === 'remove-preview' && method === 'GET') return ok(route, removePreview(state, w, key, row.group));
      if (!extra && method === 'DELETE') {
        list.splice(list.indexOf(row), 1);
        return route.fulfill({ status: 204 });
      }
    }
    return fail(route, 404, 'NOT_FOUND');
  });
}
