import type { Page, Route } from '@playwright/test';
import type { ContentsValue, CustomDirectory, DirectorySettingKey, DirectorySettingValues, DirectorySettingsOverview, DirectorySharing, PolicyGroup, PolicyRef, PolicySource, PolicyTraceStep, PolicyUnitNode, PolicyUserSetting, ProfileEditingValue, Schemas, VisibilityValue, WorkspaceMemberDetails, WorkspaceUnit } from '../../packages/api-client/src/types';
import { boardGroups, groups as groupFixtures, northwind, units as unitFixtures } from './admin-console-fixtures';
import { requestId } from './api';

/**
 * Stands in for the backend's Directory settings routes (`/v1/admin/directory-settings/*`, backend PR #152), worked out
 * the way the policies engine does: only explicit settings are stored (the organisation's and the Guests unit's are seeded),
 * and a person's setting is their highest-priority security group that has one (nested groups count), else their own
 * unit's, else the nearest unit above with one. Groups added but not saved ("Not set yet") are skipped, and deleted groups
 * are left out and pruned when read, as the backend does. Answers, status codes and refusals (with their `meta`) are the
 * backend's, checked by `e2e/directory-settings-contract.spec.ts`. Three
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
  units: readonly Pick<WorkspaceUnit, '_id' | 'name' | 'parentId' | 'isGuest' | 'path'>[];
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

/** The console mock's options with Directory settings' organisation filled in: the bank's units, and its groups (Design and Lagos office as security groups). */
export function withDirectorySettings<Options extends { units?: WorkspaceUnit[]; groups?: Group[] } & DirectorySettingsOptions>(options: Options): Options {
  const dataset = options.directorySettings;
  if (!dataset) return options;
  return { ...options, units: options.units ?? (dataset === 'bank' ? directoryBankUnits() : undefined), groups: options.groups ?? directoryGroups(dataset) };
}

/** The registry's default for everyone else, which applies only if nothing is stored at all. */
export const registryDefault = (key: DirectorySettingKey): Value => (key === 'profile-editing' ? { ...defaults.profile } : key === 'contents' ? { ...defaults.contents } : { ...defaults.visibility });

/** What a guest gets when the Guests unit has no row: never the organisation's value. */
export const guestDefault = (key: DirectorySettingKey): Value => (key === 'profile-editing' ? { ...defaults.guestsProfile } : key === 'contents' ? { ...defaults.guestsContents } : { ...defaults.guestsVisibility });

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
const ref = (world: PolicyWorld, unitId: string): PolicyRef => ({ _id: unitId, name: nameOf(world, unitId) });
const groupRef = (world: PolicyWorld, groupId: string): PolicyRef => ({ _id: groupId, name: world.groups.find((one) => one._id === groupId)?.name ?? '' });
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
  // The Guests unit never inherits: with no row of its own it gets the guest default, never the organisation's value.
  const guests = world.units.find((one) => one.isGuest)?._id;
  if (guests && chainOf(world, unitId).includes(guests)) return { source: guests, value: rows[guests] ?? guestDefault(key) };
  const source = chainOf(world, unitId).find((one) => rows[one]) ?? rootOf(world);
  return { source, value: rows[source] ?? (rows[rootOf(world)] as Value) };
}

/** Where a unit's value comes from, as the backend says it: the organisation (its root unit) or a unit's own setting. */
const unitSource = (world: PolicyWorld, unitId: string): PolicySource => ({ type: unitId === rootOf(world) ? 'organisation' : 'unit', unit: ref(world, unitId), group: null });

/** One unit as `GET …/units` lists it. */
function nodeOf(state: PolicyState, world: PolicyWorld, key: DirectorySettingKey, unitId: string): PolicyUnitNode {
  const unit = world.units.find((one) => one._id === unitId)!;
  const rows = state.units[key] as Record<string, Value>;
  return { _id: unitId, name: unit.name, path: unit.path, isRoot: !unit.parentId, isGuest: unit.isGuest, parent: unit.parentId ? ref(world, unit.parentId) : null, hasOwnSetting: Boolean(rows[unitId]) || unit.isGuest, source: unitSource(world, sourceOf(state, world, key, unitId).source) };
}

/** Every unit, top-down: whether it has its own setting, whose it follows, and its direct parent. */
export function unitNodes(state: PolicyState, world: PolicyWorld, key: DirectorySettingKey): PolicyUnitNode[] {
  const out: PolicyUnitNode[] = [];
  const walk = (unitId: string) => {
    out.push(nodeOf(state, world, key, unitId));
    for (const child of world.units.filter((one) => one.parentId === unitId)) walk(child._id);
  };
  walk(rootOf(world));
  return out;
}

/** `GET …/units/{unitId}`: the unit, whether units sit inside it, and its value. */
export const unitView = (state: PolicyState, world: PolicyWorld, key: DirectorySettingKey, unitId: string) => ({
  unit: nodeOf(state, world, key, unitId),
  hasChildren: world.units.some((one) => one.parentId === unitId),
  value: sourceOf(state, world, key, unitId).value,
});

interface Person {
  globalIdentityId: string;
  unitId: string;
}

/** What one person gets, and the steps that decide it: their groups with a setting in priority order, then their unit chain. */
/**
 * What one person gets, and the steps that decide it, as the backend's `resolvePolicy` does: their groups with a
 * setting in priority order; then their unit, each unit above it and the organisation (a guest's chain is the Guests
 * unit alone); then the default, which is in the trace only when it decides (the guest default for a guest).
 */
export function resolve(state: PolicyState, world: PolicyWorld, key: DirectorySettingKey, person: Person, groupList?: readonly { group: string; value: Value | null }[]) {
  const steps: { step: PolicyTraceStep; value: Value | null }[] = [];
  if (key !== 'visibility') {
    const list = (groupList ?? state.groups[key]) as { group: string; value: Value | null }[];
    list.forEach((row, index) => {
      if (!row.value || !world.peopleIn(row.group).has(person.globalIdentityId)) return;
      steps.push({ step: { type: 'group', unit: null, group: groupRef(world, row.group), priority: index + 1, hasSetting: true, applies: false }, value: row.value });
    });
  }
  const rows = state.units[key] as Record<string, Value>;
  const guests = world.units.find((one) => one.isGuest)?._id;
  const isGuest = person.unitId === guests;
  const chain = isGuest ? [guests!] : chainOf(world, person.unitId);
  for (const unitId of chain) {
    const row = rows[unitId] ?? null;
    steps.push({ step: { ...unitSource(world, unitId), priority: null, hasSetting: Boolean(row), applies: false }, value: row });
  }
  const fallback = isGuest ? guestDefault(key) : registryDefault(key);
  steps.push({ step: { type: 'default', unit: null, group: null, priority: null, hasSetting: true, applies: false }, value: fallback });
  const winner = steps.find((one) => one.step.hasSetting)!;
  const trace = steps.filter((one) => one.step.type !== 'default' || one === winner).map((one) => ({ ...one.step, applies: one === winner }));
  const source: PolicySource = { type: winner.step.type, unit: winner.step.unit, group: winner.step.group };
  return { value: winner.value, source, trace };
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
  const rows = state.units[key] as Record<string, Value>;
  const value = sourceOf(state, world, key, unitId).value;
  const parentValue = sourceOf(state, world, key, unit.parentId!).value;
  return { unit: ref(world, unitId), parent: ref(world, unit.parentId!), hasOwnSetting: Boolean(rows[unitId]), hasChildren: world.units.some((one) => one.parentId === unitId), value, parentValue, changes: diff(value, parentValue) };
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
  const counts = new Map<string, { field: string; from: unknown; to: unknown; count: number }>();
  for (const person of inGroup) {
    const before = resolve(state, world, key, person).value!;
    const then = resolve(state, world, key, person, after).value!;
    for (const change of diff(before, then)) {
      const k = `${change.field}:${String(change.from)}`;
      const row = counts.get(k) ?? { ...change, count: 0 };
      row.count += 1;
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

/** The registry's names for the settings, as `meta.setting` gives them. */
const registryKey = { 'profile-editing': 'directory.profile_editing', visibility: 'directory.visibility', contents: 'directory.contents' } as const satisfies Record<DirectorySettingKey, string>;

/**
 * The registry's check of a whole value against its setting's schema, as `validatePolicyValue` does: each field
 * missing or of the wrong type, and each field the schema doesn't have, with the rule it breaks.
 */
export function valueErrors(key: DirectorySettingKey, value: unknown): { field: string; rules: string[] }[] {
  const record = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const schema: Record<string, (one: unknown) => string | null> =
    key === 'visibility'
      ? { mode: (one) => (['none', 'all', 'custom'].includes(one as string) ? null : 'isEnum'), directory: (one) => (record.mode !== 'custom' || (typeof one === 'string' && /^[0-9a-f]{24}$/.test(one)) ? null : 'isMongoId') }
      : Object.fromEntries(Object.keys(key === 'contents' ? defaults.contents : defaults.profile).map((field) => [field, (one: unknown) => (typeof one === 'boolean' ? null : 'isBoolean')]));
  return [
    ...Object.entries(schema).flatMap(([field, check]) => {
      const rule = check(record[field]);
      return rule ? [{ field, rules: [rule] }] : [];
    }),
    ...Object.keys(record).filter((field) => !(field in schema)).map((field) => ({ field, rules: ['whitelistValidation'] })),
  ];
}

// --- the routes ---
const ok = (route: Route, data: unknown, meta: Record<string, unknown> = {}, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data, meta: { requestId, ...meta } }) });
const fail = (route: Route, status: number, code: string, meta: Record<string, unknown> = {}): Promise<void> => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code, message: `Server said: ${code}` }, meta: { ...meta, requestId } }) });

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
    // Skip-when-shown: a deleted group is left out of every list and pruned from storage (no group.deleted event).
    const exists = (groupId: string) => w.groups.some((one) => one._id === groupId);
    state.groups['profile-editing'] = state.groups['profile-editing'].filter((row) => exists(row.group));
    state.groups.contents = state.groups.contents.filter((row) => exists(row.group));
    for (const directory of state.directories) directory.groups = directory.groups.filter(exists);
    /** The global pipe's refusal of a body its DTO rejects. */
    const invalid = (...validationErrors: string[]) => fail(route, 400, 'VALIDATION_ERROR', { validationErrors });

    if (!parts.length && method === 'GET') return ok(route, overviewOf(state, w));
    if (parts[0] === 'sharing' && parts.length === 1 && method === 'PATCH') {
      const allowed = { addresses: ['all', 'aliases', 'primary', 'own_domain'], contactsDirectory: ['people', 'shared_contacts', 'people_and_shared_contacts'], externalApps: ['basic_profile', 'directory_and_basic_profile'] } as Record<string, string[]>;
      for (const [key, value] of Object.entries(body ?? {})) {
        if (key === 'contactSharing' ? typeof value !== 'boolean' : allowed[key] && !allowed[key].includes(value as string)) return invalid(`${key} is not valid`);
      }
      // The global pipe drops fields the DTO doesn't have.
      for (const key of Object.keys(defaults.sharing)) if (body && key in body) Object.assign(state.sharing, { [key]: body[key] });
      return ok(route, state.sharing);
    }

    const paged = <T,>(items: T[]) => {
      const limit = Math.min(100, Number(url.searchParams.get('limit') ?? 20));
      const pageNo = Math.max(1, Number(url.searchParams.get('page') ?? 1));
      const totalPages = Math.max(1, Math.ceil(items.length / limit));
      return [items.slice((pageNo - 1) * limit, pageNo * limit), { page: pageNo, limit, total: items.length, totalPages, nextPage: pageNo < totalPages ? pageNo + 1 : null, previousPage: pageNo > 1 ? pageNo - 1 : null }] as const;
    };
    const search = url.searchParams.get('search')?.trim().toLowerCase();

    // --- custom directories ---
    if (parts[0] === 'custom-directories') {
      const directoryId = parts[1];
      if (!directoryId && method === 'GET') {
        const shown = state.directories.map((one) => directoryShown(state, w, one)).filter((one) => !search || one.name.toLowerCase().includes(search));
        shown.sort((a, b) => a.name.localeCompare(b.name));
        const [items, meta] = paged(shown);
        return ok(route, items, meta);
      }
      // The DTO's checks (400), then the service's: a blank name (422), groups that don't exist (404) or aren't security groups (422), a name in use (409).
      const checkBody = (input: Record<string, unknown> | null, existing: StoredDirectory | null): { refused: readonly [number, string, Record<string, unknown>?] } | { refused: null; name: string; groups: string[] } => {
        const sent = { name: input?.name, groupIds: input?.groupIds };
        if (!existing || sent.name !== undefined) {
          if (typeof sent.name !== 'string' || !sent.name.length) return { refused: [400, 'VALIDATION_ERROR', { validationErrors: ['name must be longer than or equal to 1 characters'] }] };
          if (sent.name.length > 30) return { refused: [400, 'VALIDATION_ERROR', { validationErrors: ['name must be shorter than or equal to 30 characters'] }] };
        }
        if (!existing || sent.groupIds !== undefined) {
          if (!Array.isArray(sent.groupIds) || !sent.groupIds.length) return { refused: [400, 'VALIDATION_ERROR', { validationErrors: ['groupIds must contain at least 1 elements'] }] };
          if (new Set(sent.groupIds).size !== sent.groupIds.length) return { refused: [400, 'VALIDATION_ERROR', { validationErrors: ["All groupIds's elements must be unique"] }] };
        }
        const name = typeof sent.name === 'string' ? sent.name.trim() : existing!.name;
        if (!name) return { refused: [422, 'VALIDATION_ERROR'] };
        const groupList = Array.isArray(sent.groupIds) ? (sent.groupIds as string[]) : existing!.groups;
        const missing = groupList.filter((groupId) => !exists(groupId));
        if (missing.length) return { refused: [404, 'RESOURCE_NOT_FOUND', { groups: missing }] };
        const others = groupList.filter((groupId) => !isSecurity(w.groups.find((one) => one._id === groupId)));
        if (others.length) return { refused: [422, 'GROUP_NOT_SECURITY', { groups: others }] };
        if (state.directories.some((one) => one._id !== existing?._id && one.name.toLowerCase() === name.toLowerCase())) return { refused: [409, 'DIRECTORY_NAME_TAKEN'] };
        return { refused: null, name, groups: groupList };
      };
      if (!directoryId && method === 'POST') {
        if (state.directories.length >= DIRECTORY_LIMIT) return fail(route, 409, 'DIRECTORY_LIMIT_REACHED');
        const checked = checkBody(body, null);
        if (checked.refused) return fail(route, checked.refused[0], checked.refused[1], checked.refused[2]);
        const made: StoredDirectory = { _id: id('64f00000000000000000d', ++state.made), name: checked.name, groups: checked.groups, createdAt: at, updatedAt: at };
        state.directories.push(made);
        return ok(route, directoryShown(state, w, made), {}, 201);
      }
      const stored = state.directories.find((one) => one._id === directoryId);
      if (!stored) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      if (method === 'PATCH') {
        const checked = checkBody(body, stored);
        if (checked.refused) return fail(route, checked.refused[0], checked.refused[1], checked.refused[2]);
        Object.assign(stored, { name: checked.name, groups: checked.groups, updatedAt: at });
        return ok(route, directoryShown(state, w, stored));
      }
      if (method === 'DELETE') {
        const users = directoryShown(state, w, stored).usedBy;
        if (users.length) return fail(route, 409, 'DIRECTORY_IN_USE', { units: users });
        state.directories.splice(state.directories.indexOf(stored), 1);
        return ok(route, null);
      }
      return fail(route, 404, 'RESOURCE_NOT_FOUND');
    }

    // --- one setting ---
    const key = parts[0] as DirectorySettingKey;
    if (!settingKeys.includes(key)) return fail(route, 404, 'POLICY_SETTING_UNKNOWN', { setting: key });
    /** A value is checked against its setting's schema; a non-custom Visibility stores no directory, and a custom one needs a directory of the organisation. */
    const checkValue = (value: unknown): { refused: readonly [number, string, Record<string, unknown>] } | { refused: null; value: Value } => {
      const errors = valueErrors(key, value);
      if (errors.length) return { refused: [422, 'POLICY_VALUE_INVALID', { setting: registryKey[key], errors }] };
      if (key !== 'visibility') return { refused: null, value: value as Value };
      const visibility = value as VisibilityValue;
      if (visibility.mode !== 'custom') return { refused: null, value: { mode: visibility.mode, directory: null } };
      if (!state.directories.some((one) => one._id === visibility.directory)) return { refused: [422, 'VALIDATION_ERROR', { directory: visibility.directory }] };
      return { refused: null, value: { mode: 'custom', directory: visibility.directory } };
    };
    const [, kind, target, extra] = parts;
    const rows = state.units[key] as Record<string, Value>;
    if (kind === 'units') {
      if (!target && method === 'GET') {
        const nodes = unitNodes(state, w, key);
        return ok(route, nodes, { total: nodes.length });
      }
      const unit = w.units.find((one) => one._id === target);
      if (!unit) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      if (!extra && method === 'GET') return ok(route, unitView(state, w, key, unit._id));
      if (extra === 'inherit-preview' && method === 'GET') {
        if (!unit.parentId) return fail(route, 422, 'POLICY_TOP_LEVEL_FIXED');
        if (unit.isGuest) return fail(route, 422, 'POLICY_GUEST_UNIT_FIXED');
        return ok(route, inheritPreview(state, w, key, unit._id));
      }
      if (!extra && method === 'PUT') {
        const checked = checkValue(body?.value);
        if (checked.refused) return fail(route, ...checked.refused);
        rows[unit._id] = checked.value;
        return ok(route, unitView(state, w, key, unit._id));
      }
      if (!extra && method === 'DELETE') {
        if (!unit.parentId) return fail(route, 422, 'POLICY_TOP_LEVEL_FIXED');
        if (unit.isGuest) return fail(route, 422, 'POLICY_GUEST_UNIT_FIXED');
        delete rows[unit._id];
        return ok(route, unitView(state, w, key, unit._id));
      }
      return fail(route, 404, 'RESOURCE_NOT_FOUND');
    }
    if (kind === 'users' && target && method === 'GET') {
      const member = w.members.find((one) => one._id === target && one.status !== 'removed');
      if (!member) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      const unitId = w.unitOfPath(member.ouPath ?? '/') ?? rootOf(w);
      const found = resolve(state, w, key, { globalIdentityId: member.globalIdentityId, unitId });
      const answer: PolicyUserSetting<DirectorySettingKey> = {
        member: { memberId: member._id, displayName: member.person?.displayName ?? null, email: member.person?.email ?? null, isGuest: unitId === w.units.find((one) => one.isGuest)?._id, unit: ref(w, unitId) },
        value: found.value!,
        source: found.source ?? { type: 'default', unit: null, group: null },
        trace: found.trace,
      };
      return ok(route, answer);
    }
    if (kind === 'groups') {
      if (key === 'visibility') return fail(route, 422, 'POLICY_SCOPE_NOT_ALLOWED', { setting: registryKey[key], scope: 'group' });
      const list = state.groups[key] as { group: string; value: Value | null }[];
      const entries = (): PolicyGroup<DirectorySettingKey>[] =>
        list.flatMap((row, index) => {
          const group = w.groups.find((one) => one._id === row.group);
          return group ? [{ group: { _id: group._id, name: group.name, email: group.email, isSecurity: isSecurity(group), memberCount: w.peopleIn(group._id).size }, priority: index + 1, hasSetting: Boolean(row.value), value: row.value }] : [];
        });
      if (!target && method === 'GET') {
        const [items, meta] = paged(entries().filter((one) => !search || `${one.group.name} ${one.group.email}`.toLowerCase().includes(search)));
        return ok(route, items, meta);
      }
      if (!target && method === 'POST') {
        const group = w.groups.find((one) => one._id === body?.groupId);
        if (!group) return fail(route, 404, 'RESOURCE_NOT_FOUND');
        if (!isSecurity(group)) return fail(route, 422, 'GROUP_NOT_SECURITY', { groups: [group._id] });
        if (!list.some((row) => row.group === group._id)) list.push({ group: group._id, value: null });
        return ok(route, entries().find((one) => one.group._id === group._id), {}, 201);
      }
      if (target === 'order' && method === 'PUT') {
        const order = (body?.groupIds ?? []) as string[];
        if (new Set(order).size !== order.length) return invalid("All groupIds's elements must be unique");
        if (order.length !== list.length || !list.every((row) => order.includes(row.group))) return fail(route, 409, 'POLICY_ORDER_MISMATCH');
        list.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
        const ordered = entries();
        return ok(route, ordered, { total: ordered.length });
      }
      const row = list.find((one) => one.group === target);
      const checked = !extra && method === 'PUT' ? checkValue(body?.value) : null;
      if (checked?.refused) return fail(route, ...checked.refused);
      if (!row) return fail(route, 404, 'POLICY_GROUP_NOT_LISTED', { group: target });
      if (checked) {
        row.value = checked.value;
        return ok(route, entries().find((one) => one.group._id === row.group));
      }
      if (extra === 'remove-preview' && method === 'GET') return ok(route, removePreview(state, w, key, row.group));
      if (!extra && method === 'DELETE') {
        list.splice(list.indexOf(row), 1);
        return ok(route, null);
      }
    }
    return fail(route, 404, 'RESOURCE_NOT_FOUND');
  });
}
