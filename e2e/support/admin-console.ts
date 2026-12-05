import type { Page, Route } from '@playwright/test';
import type { AdminDashboard, BillingSummary, MemberAlias, MemberListQuery, Schemas, UpdateMemberBody, WorkspaceDomain, WorkspaceMember, WorkspaceMemberDetails, WorkspaceUnit } from '../../packages/api-client/src/types';
import { amara, dashboardOf, deletedPeople, domains, groups, kofiAlias, northwind, people, securityStateOf, units, workspaceOf } from './admin-console-fixtures';
import type { SecurityState } from './admin-console-fixtures';
import { mockApi, requestId } from './api';
import type { MockApi } from './api';

/** The Admin console is served by its own preview server (see playwright.config.ts). */
export const adminConsoleUrl = 'http://localhost:4177';

export interface AdminConsoleOptions {
  /** The people in the workspace. The six on the Users board by default. */
  members?: WorkspaceMemberDetails[];
  domains?: WorkspaceDomain[];
  units?: WorkspaceUnit[];
  /** The people a bulk action (`POST …/members/bulk-*`) refuses, each with the backend's code; the rest go through. */
  bulkRefusals?: { memberId: string; code: string }[];
  /** Changes to the workspace's billing, in `GET /admin/tenants/me` and the dashboard alike. A trial with 12 days left by default. */
  billing?: Partial<BillingSummary>;
  /** Home's setup steps in place of those worked out from the people and domains; the counts follow them. */
  setup?: AdminDashboard['setup']['items'];
  /** Admin paths (`/v1/admin/dashboard`, say) the backend refuses with 402 `SUBSCRIPTION_REQUIRED`, as before a trial starts. */
  subscriptionRequired?: string[];
  /** Each person's aliases, by member id. Kofi's one alias, as drawn, by default. */
  aliases?: Record<string, MemberAlias[]>;
  /** How many seats the plan has; adding people past it is refused with `SEAT_LIMIT_REACHED`. 10 by default. */
  seatLimit?: number;
  /** Each person's Security tab, by member id. Kofi's as the boards draw it, and the member record's for everyone else, by default. */
  security?: Record<string, SecurityState>;

  // Each module's options, in its own section, so parallel changes don't touch the same lines.
  // --- groups ---
  // --- end groups ---
  // --- target-audiences ---
  // --- end target-audiences ---
  // --- units ---
  /** The units the server refuses to delete as not empty, with what it says is left, by unit id; otherwise it counts what is in them. */
  unitsNotEmpty?: Record<string, { people: number; subUnits: { _id: string; name: string }[] }>;
  // --- end units ---
  // --- members unit move ---
  // --- end members unit move ---
}

/** The backup codes the mock's `POST …/backup-codes` hands out: examples in the backend's shape, never real secrets. */
export const exampleBackupCodes = ['3f9a1c0b7e', 'a02d5e8c41', '5b7e0d2f93', 'c4a81e6b07', '09d3f5a2c8', 'e61b7c4d90', '7a2c9e0f15', 'b8f40d16a3'];

/** The one generated password the mock's resets hand out: an example, never a real secret. */
export const generatedPassword = 'Okapi-zambezi-31!';
const ALIAS_LIMIT = 30;
const SEAT_LIMIT = 10;

export interface AdminConsoleMock {
  /** Every request the page made, the sign-in ones and the admin ones alike. */
  calls: MockApi['calls'];
  /** The slot Amara is signed in at. */
  slot: number;
  /** Makes the next request to `path` (`/v1/admin/members`, say) go wrong once; see `MockApi.failNext`. */
  failNext: MockApi['failNext'];
}

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 20;

const ok = (route: Route, data: unknown, meta: Record<string, unknown> = {}, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data, meta: { requestId, ...meta } }) });
const fail = (route: Route, status: number, code: string, meta: Record<string, unknown> = {}) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code, message: `Server said: ${code}` }, meta: { ...meta, requestId } }) });

/** Up to 3 free addresses close to a taken one, as the backend offers them. */
const suggestionsFor = (address: string, taken: (candidate: string) => boolean) => {
  const [local, domain] = address.split('@');
  return [`${local}1`, `${local}.2`, `${local}.northwind`].map((candidate) => `${candidate}@${domain}`).filter((candidate) => !taken(candidate)).slice(0, 3);
};

const csv = (value: string | null) => (value ? value.split(',').map((part) => part.trim()).filter(Boolean) : []);
const flag = (value: string | null, fallback: boolean) => (value === null ? fallback : value === 'true' || value === '1');
const within = (path: string, unitPath: string) => path === unitPath || unitPath === '/' || path.startsWith(`${unitPath}/`);
const nameOf = (member: WorkspaceMember) => member.person?.displayName ?? member.person?.email ?? '';

/** `GET /admin/members` as the backend filters, sorts and pages it. Without `status`, removed people are left out. */
function listMembers(all: readonly WorkspaceMemberDetails[], unitList: readonly WorkspaceUnit[], query: URLSearchParams) {
  const search = query.get('search')?.trim().toLowerCase();
  const status = query.get('status') as MemberListQuery['status'] | null;
  const unitPaths = csv(query.get('ouIds')).map((id) => unitList.find((unit) => unit._id === id)?.path);
  const subUnits = flag(query.get('includeSubUnits'), true);
  const role = query.get('role');
  const type = query.get('type');
  const enrolled = query.get('isTwoStepEnrolled');
  const sort = (query.get('sort') ?? 'createdAt') as NonNullable<MemberListQuery['sort']>;
  const order = query.get('order') === 'ASC' ? 1 : -1;
  const keyOf = (member: WorkspaceMember) => (sort === 'name' ? nameOf(member).toLowerCase() : sort === 'lastSignInAt' ? (member.lastSignInAt ?? '') : (member.createdAt ?? ''));

  const matches = all
    .filter((member) => (status ? member.status === status : member.status !== 'removed'))
    .filter((member) => !search || [member.person?.displayName, member.person?.firstName, member.person?.lastName, member.person?.email].some((field) => field?.toLowerCase().startsWith(search)))
    .filter((member) => !unitPaths.length || unitPaths.some((path) => path !== undefined && (subUnits ? within(member.ouPath ?? '/', path) : (member.ouPath ?? '/') === path)))
    .filter((member) => !role || member.role === role)
    .filter((member) => !type || member.type === type)
    .filter((member) => enrolled === null || member.twoStep.enrolled === flag(enrolled, false))
    // The list carries no password state; only one member's page does.
    .map((member): WorkspaceMember => {
      const listed: Partial<WorkspaceMemberDetails> = { ...member };
      delete listed.security;
      return listed as WorkspaceMember;
    });

  const limit = Number(query.get('limit') ?? DEFAULT_LIMIT);
  if (query.get('paginationMode') === 'cursor') {
    // Cursor mode sorts by id; the cursor is the last id seen, opaque to the client.
    const byId = matches.sort((a, b) => a._id.localeCompare(b._id));
    const after = query.get('cursor') ? Buffer.from(query.get('cursor')!, 'base64url').toString('utf8') : null;
    const rest = after ? byId.filter((member) => member._id > after) : byId;
    const items = rest.slice(0, limit);
    const hasMore = rest.length > limit;
    return { items, meta: { limit, hasMore, nextCursor: hasMore ? Buffer.from(items.at(-1)!._id, 'utf8').toString('base64url') : null } };
  }
  const sorted = matches.sort((a, b) => order * keyOf(a).localeCompare(keyOf(b)));
  const page = Math.max(1, Number(query.get('page') ?? 1));
  const totalPages = Math.max(1, Math.ceil(sorted.length / limit));
  return {
    items: sorted.slice((page - 1) * limit, page * limit),
    meta: { page, limit, total: sorted.length, totalPages, nextPage: page < totalPages ? page + 1 : null, previousPage: page > 1 ? page - 1 : null },
  };
}

/**
 * Stands in for the backend behind the Admin console, signed in as Amara, Northwind Studio's owner, in her
 * browser's slot 0. The sign-in endpoints are the accounts mock's (`mockApi`); the admin ones answer from
 * `admin-console-fixtures.ts`. A path the console calls that is not mocked here answers 404 `NOT_FOUND`.
 */
export async function mockAdminConsole(page: Page, options: AdminConsoleOptions = {}): Promise<AdminConsoleMock> {
  const membership = { organisation: northwind.name, role: 'OWNER' as const };
  const api = await mockApi(page, {
    remembered: [{ email: amara.email, displayName: amara.displayName, kind: 'business', ...membership }],
    memberships: { [amara.email]: membership },
  });
  const slot = api.signInAs(amara.email);

  // A copy, so what a test changes stays in that test.
  const members: WorkspaceMemberDetails[] = structuredClone(options.members ?? [...Object.values(people), ...Object.values(deletedPeople)]);
  const aliases = new Map<string, MemberAlias[]>(Object.entries(structuredClone(options.aliases ?? { [people.kofi._id]: [kofiAlias] })));
  const resets = new Map<string, string>();
  const securityStates = new Map<string, SecurityState>(Object.entries(structuredClone(options.security ?? {})));
  const securityOf = (member: WorkspaceMemberDetails) => {
    if (!securityStates.has(member._id)) securityStates.set(member._id, securityStateOf(member));
    return securityStates.get(member._id)!;
  };
  /** A page of one person's keys or devices, as the backend pages them. */
  const pageOf = <T,>(items: T[], query: URLSearchParams) => {
    const limit = Number(query.get('limit') ?? DEFAULT_LIMIT);
    const page = Math.max(1, Number(query.get('page') ?? 1));
    const totalPages = Math.max(1, Math.ceil(items.length / limit));
    return { items: items.slice((page - 1) * limit, page * limit), meta: { page, limit, total: items.length, totalPages, nextPage: page < totalPages ? page + 1 : null, previousPage: page > 1 ? page - 1 : null } };
  };
  let made = 0;
  const domainList = options.domains ?? domains;
  const unitList = (options.units ?? Object.values(units)).map((unit) => ({ ...unit, memberCount: members.filter((member) => member.status !== 'removed' && (member.ouPath ?? '/') === unit.path).length }));

  // Registered after the accounts mock, so these are asked first; anything else falls through to it.
  await page.route('**/api/v1/admin/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, '');
    const bulk = request.method() === 'POST' && /^\/v1\/admin\/members\/bulk-(move|suspend|reactivate|remove)$/.test(path);
    // What the backend's guards answer without a session; the accounts mock checks the token itself on its own paths.
    if (request.headers()['x-yahel-client'] !== 'web') return route.fallback();
    const authorization = request.headers()['authorization'];
    const body: unknown = request.method() === 'GET' || request.method() === 'DELETE' ? null : request.postDataJSON();
    api.calls.push({ method: request.method(), path, body, authorization, client: 'web' });
    if (!authorization?.startsWith('Bearer ')) return fail(route, 401, 'SESSION_EXPIRED');

    if (bulk) {
      const { memberIds } = body as { memberIds: string[]; ouId?: string };
      const failed = (options.bulkRefusals ?? []).filter((one) => memberIds.includes(one.memberId));
      return ok(route, { succeeded: memberIds.filter((id) => !failed.some((one) => one.memberId === id)), failed });
    }

    if (options.subscriptionRequired?.includes(path)) return fail(route, 402, 'SUBSCRIPTION_REQUIRED');
    if (request.method() !== 'GET') return write(route, request.method(), path, body);
    if (path === '/v1/admin/tenants/me') {
      const workspace = workspaceOf(members, domainList);
      return ok(route, { ...workspace, billing: { ...workspace.billing, ...options.billing } });
    }
    if (path === '/v1/admin/dashboard') {
      const dashboard = dashboardOf(members, domainList);
      const items = options.setup ?? dashboard.setup.items;
      const available = items.filter((item) => item.available);
      return ok(route, {
        ...dashboard,
        billing: { ...dashboard.billing, ...options.billing },
        setup: { items, available: available.length, done: available.filter((item) => item.done).length },
      });
    }
    if (path === '/v1/admin/domains') return ok(route, domainList);
    if (path === '/v1/admin/organizational-units') return ok(route, unitList);
    if (path === '/v1/admin/groups') return ok(route, groups, { page: 1, limit: MAX_LIMIT, total: groups.length, totalPages: 1, nextPage: null, previousPage: null });

    // Each module's reads, in its own section.
    // --- groups ---
    // --- end groups ---
    // --- target-audiences ---
    // --- end target-audiences ---
    // --- units ---
    // A bulk move is answered before the sections, so the people it moved are moved here, before anyone is listed.
    for (const call of api.calls as (MockApi['calls'][number] & { unitsApplied?: boolean })[]) {
      if (call.unitsApplied || call.method !== 'POST' || call.path !== '/v1/admin/members/bulk-move') continue;
      call.unitsApplied = true;
      const { memberIds, ouId } = call.body as Schemas['BulkMoveMembersDto'];
      const to = unitList.find((unit) => unit._id === ouId);
      const refused = new Set((options.bulkRefusals ?? []).map((one) => one.memberId));
      for (const member of members) {
        if (!to || to.isGuest || !memberIds.includes(member._id) || refused.has(member._id) || member.type === 'guest') continue;
        member.ouPath = to.path;
        member.ou = { _id: to._id, name: to.name, path: to.path };
      }
      for (const unit of unitList) unit.memberCount = members.filter((member) => member.status !== 'removed' && (member.ouPath ?? '/') === unit.path).length;
    }
    const oneUnit = /^\/v1\/admin\/organizational-units\/([^/]+)$/.exec(path);
    if (oneUnit) {
      const unit = unitList.find((known) => known._id === oneUnit[1]);
      return unit ? ok(route, unit) : fail(route, 404, 'RESOURCE_NOT_FOUND');
    }
    // --- end units ---
    // --- members unit move ---
    // --- end members unit move ---

    if (path === '/v1/admin/members') {
      if (Number(url.searchParams.get('limit') ?? DEFAULT_LIMIT) > MAX_LIMIT) return fail(route, 422, 'VALIDATION_ERROR');
      const { items, meta } = listMembers(members, unitList, url.searchParams);
      return ok(route, items, meta);
    }
    const listed = /^\/v1\/admin\/members\/([^/]+)\/aliases$/.exec(path);
    if (listed) {
      const items = aliases.get(listed[1]!) ?? [];
      return ok(route, items, { page: 1, limit: ALIAS_LIMIT, total: items.length, totalPages: 1, nextPage: null, previousPage: null });
    }
    // A person's Security tab: reads are allowed on yourself and the owner, never on an account the organisation doesn't own.
    const secured = /^\/v1\/admin\/members\/([^/]+)\/(security|passkeys|devices)$/.exec(path);
    if (secured) {
      const member = members.find((known) => known._id === secured[1] && known.status !== 'removed');
      if (!member) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      if (member.type === 'guest') return fail(route, 403, 'MEMBER_NOT_MANAGED');
      const state = securityOf(member);
      if (secured[2] === 'passkeys') {
        const { items, meta } = pageOf(state.passkeys, url.searchParams);
        return ok(route, items, meta);
      }
      if (secured[2] === 'devices') {
        const { items, meta } = pageOf(state.devices, url.searchParams);
        return ok(route, items, meta);
      }
      return ok(route, {
        password: state.password,
        twoStep: { enrolled: member.twoStep.enrolled, methods: member.twoStep.methods ?? [], required: member.twoStep.required, backupCodesRemaining: member.twoStep.methods?.includes('totp') ? state.backupCodesRemaining : 0 },
        recovery: state.recovery,
        counts: { passkeys: state.passkeys.length, devices: state.devices.length },
      });
    }
    const one = /^\/v1\/admin\/members\/([^/]+)$/.exec(path);
    if (one) {
      const member = members.find((known) => known._id === one[1] && known.status !== 'removed');
      return member ? ok(route, member) : fail(route, 404, 'RESOURCE_NOT_FOUND');
    }
    return route.fallback();
  });

  const verified = (domain: string) => domainList.some((known) => known.domain === domain && known.status === 'verified');
  const inUse = (address: string) => members.some((member) => member.person?.email === address) || [...aliases.values()].some((list) => list.some((alias) => alias.address === address));
  const taken = (route: Route, address: string) => fail(route, 409, 'ADDRESS_UNAVAILABLE', { conflictingAddress: address, suggestions: suggestionsFor(address, inUse) });

  /** The admin writes the person page and Add people make, as the backend answers them, changing the mock's people as it goes. */
  async function write(route: Route, method: string, path: string, body: unknown) {
    if (method === 'POST' && path === '/v1/admin/members/address-availability') {
      const { addresses } = body as Schemas['MemberAddressesDto'];
      return ok(route, {
        items: addresses.map(({ username, domain }) => {
          const address = `${username}@${domain}`;
          if (!verified(domain)) return { address, available: false, code: 'DOMAIN_NOT_VERIFIED', suggestions: [] };
          return inUse(address) ? { address, available: false, suggestions: suggestionsFor(address, inUse) } : { address, available: true, suggestions: [] };
        }),
      });
    }
    if (method === 'POST' && path === '/v1/admin/members') {
      const { people: toAdd, ouId } = body as Schemas['CreateMembersDto'];
      const seats = members.filter((member) => member.type === 'internal' && member.status !== 'removed').length;
      const limit = options.seatLimit ?? SEAT_LIMIT;
      if (seats + toAdd.length > limit) return fail(route, 402, 'SEAT_LIMIT_REACHED', { limit, used: seats, requested: toAdd.length });
      const rows = toAdd.flatMap((one, index) => (!verified(one.domain) ? [{ index, field: 'domain', code: 'DOMAIN_NOT_VERIFIED' }] : inUse(`${one.username}@${one.domain}`) ? [{ index, field: 'username', code: 'ADDRESS_UNAVAILABLE' }] : []));
      // As the backend refuses a batch: one VALIDATION_ERROR, each row's problem in `meta.rows`.
      if (rows.length) return fail(route, 422, 'VALIDATION_ERROR', { rows });
      const unit = unitList.find((known) => known._id === ouId) ?? unitList.find((known) => known.path === '/')!;
      const items = toAdd.map((one) => {
        const memberId = `64f0000000000000000009${String(++made).padStart(2, '0')}`;
        const email = `${one.username}@${one.domain}`;
        const base = structuredClone(people.tunde);
        members.push({ ...base, _id: memberId, globalIdentityId: `${memberId}g`, ouPath: unit.path, ou: { _id: unit._id, name: unit.name, path: unit.path }, inviteSentTo: one.sendTo ?? null, person: { ...base.person!, displayName: [one.firstName, one.lastName].filter(Boolean).join(' '), firstName: one.firstName, lastName: one.lastName ?? null, email } });
        return { email, memberId, ou: { _id: unit._id, name: unit.name }, sentTo: one.sendTo ?? amara.email };
      });
      return ok(route, { items }, {}, 201);
    }

    // Each module's writes, in its own section.
    // --- groups ---
    // --- end groups ---
    // --- target-audiences ---
    // --- end target-audiences ---
    // --- units ---
    // As the backend's units service answers: the top level and Guests are locked, Guests holds no units, names are unique among siblings, and only an empty unit goes.
    const unitPath = /^\/v1\/admin\/organizational-units(?:\/([^/]+))?(\/move)?$/.exec(path);
    if (unitPath) {
      const [, unitId, isMove] = unitPath;
      const unit = unitId ? unitList.find((known) => known._id === unitId) : undefined;
      const root = unitList.find((known) => known.path === '/')!;
      const slug = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const pathIn = (parent: WorkspaceUnit, name: string) => `${parent.path === '/' ? '' : parent.path}/${slug(name)}`;
      const taken = (parentId: string, name: string, self?: string) => unitList.some((known) => known.parentId === parentId && known._id !== self && known.name.trim().toLowerCase() === name.trim().toLowerCase());
      const rename = (from: string, to: string) => {
        const moveUnder = (value: string) => (value === from ? to : value.startsWith(`${from}/`) ? `${to}${value.slice(from.length)}` : value);
        for (const known of unitList) known.path = moveUnder(known.path);
        for (const member of members) {
          member.ouPath = moveUnder(member.ouPath ?? '/');
          if (member.ou) member.ou = { ...member.ou, path: moveUnder(member.ou.path) };
        }
      };
      if (method === 'POST' && !unitId) {
        const { name, description, parentId } = body as Schemas['CreateOuDto'];
        const parent = parentId ? unitList.find((known) => known._id === parentId) : root;
        if (!parent) return fail(route, 404, 'RESOURCE_NOT_FOUND');
        if (parent.isGuest) return fail(route, 422, 'OU_GUEST_NO_CHILDREN');
        if (taken(parent._id, name)) return fail(route, 409, 'DUPLICATE_RECORD');
        const created: WorkspaceUnit = { _id: `64f0000000000000000003${String(unitList.length + 10).padStart(2, '0')}`, tenantId: root.tenantId, name, description: description ?? null, path: pathIn(parent, name), parentId: parent._id, isGuest: false, memberCount: 0 };
        unitList.push(created);
        return ok(route, created, {}, 201);
      }
      if (!unit) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      const locked = unit.path === '/' || unit.isGuest;
      if (method === 'PATCH' && isMove) {
        const { parentId } = body as Schemas['MoveOuDto'];
        const parent = unitList.find((known) => known._id === parentId);
        if (locked) return fail(route, 403, 'FORBIDDEN');
        if (!parent) return fail(route, 404, 'RESOURCE_NOT_FOUND');
        if (parent.isGuest) return fail(route, 422, 'OU_GUEST_NO_CHILDREN');
        if (parent.path === unit.path || parent.path.startsWith(`${unit.path}/`)) return fail(route, 422, 'VALIDATION_ERROR');
        if (taken(parent._id, unit.name, unit._id)) return fail(route, 409, 'DUPLICATE_RECORD');
        rename(unit.path, pathIn(parent, unit.name));
        unit.parentId = parent._id;
        return ok(route, unit);
      }
      if (method === 'PATCH') {
        const change = body as Schemas['UpdateOuDto'];
        if (locked) return fail(route, 403, 'FORBIDDEN');
        if (change.name && taken(unit.parentId ?? '', change.name, unit._id)) return fail(route, 409, 'DUPLICATE_RECORD');
        if (change.name) {
          const parent = unitList.find((known) => known._id === unit.parentId) ?? root;
          rename(unit.path, pathIn(parent, change.name));
          unit.name = change.name;
        }
        if (change.description !== undefined) unit.description = change.description;
        return ok(route, unit);
      }
      if (method === 'DELETE') {
        if (locked) return fail(route, 403, 'FORBIDDEN');
        const people = members.filter((member) => member.status !== 'removed' && member.ouPath === unit.path).length;
        const subUnits = unitList.filter((known) => known.parentId === unit._id).map((known) => ({ _id: known._id, name: known.name }));
        const said = options.unitsNotEmpty?.[unit._id];
        if (said || people || subUnits.length) return fail(route, 422, 'OU_NOT_EMPTY', said ?? { people, subUnits });
        unitList.splice(unitList.indexOf(unit), 1);
        return ok(route, null);
      }
    }
    // --- end units ---
    // --- members unit move ---
    const moved = /^\/v1\/admin\/members\/([^/]+)\/ou$/.exec(path);
    if (method === 'PATCH' && moved) {
      const one = members.find((known) => known._id === moved[1] && known.status !== 'removed');
      const unit = unitList.find((known) => known._id === (body as Schemas['ChangeMemberOuDto']).ouId);
      if (!one || !unit) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      one.ouPath = unit.path;
      one.ou = { _id: unit._id, name: unit.name, path: unit.path };
      return ok(route, one);
    }
    // --- end members unit move ---

    const match = /^\/v1\/admin\/members\/([^/]+)(\/.*)?$/.exec(path);
    const member = match && members.find((known) => known._id === match[1] && known.status !== 'removed');
    if (!match || !member) return fail(route, 404, 'RESOURCE_NOT_FOUND');
    const rest = match[2] ?? '';
    const isYou = member.globalIdentityId === amara.globalId;
    const guarded = () => (isYou ? 'MEMBER_SELF_ACTION_FORBIDDEN' : member.role === 'OWNER' ? 'MEMBER_OWNER_PROTECTED' : member.type === 'guest' ? 'MEMBER_NOT_MANAGED' : null);

    if (method === 'PATCH' && rest === '') {
      const change = body as UpdateMemberBody;
      if (member.role === 'OWNER' && !isYou) return fail(route, 403, 'MEMBER_OWNER_PROTECTED');
      if (member.person && change.firstName !== undefined) member.person.firstName = change.firstName;
      if (member.person && change.lastName !== undefined) member.person.lastName = change.lastName;
      if (member.person && (change.firstName !== undefined || change.lastName !== undefined)) member.person.displayName = [member.person.firstName, member.person.lastName].filter(Boolean).join(' ');
      Object.assign(member.profile.contact, change.profile?.contact ?? {});
      Object.assign(member.profile.employee, change.profile?.employee ?? {});
      if (change.role) member.role = change.role;
      return ok(route, member);
    }
    if (method === 'PUT' && rest === '/primary-address') {
      const refused = guarded();
      if (refused) return fail(route, 403, refused);
      const { username, domain } = body as Schemas['ChangePrimaryAddressDto'];
      const address = `${username}@${domain}`;
      if (!verified(domain)) return fail(route, 422, 'DOMAIN_NOT_VERIFIED');
      if (inUse(address)) return taken(route, address);
      const previous = member.person!.email!;
      member.person!.email = address;
      aliases.set(member._id, [...(aliases.get(member._id) ?? []), { _id: `${member._id}-alias-${previous}`, address: previous, domain, createdAt: new Date().toISOString() }]);
      return ok(route, { email: address, previousEmailKeptAsAlias: previous, signInDetailsResent: member.status === 'invited' });
    }
    if (method === 'POST' && rest === '/aliases') {
      if (member.type === 'guest') return fail(route, 403, 'MEMBER_NOT_MANAGED');
      const { username, domain } = body as Schemas['AddMemberAliasDto'];
      const address = `${username}@${domain}`;
      if (!verified(domain)) return fail(route, 422, 'DOMAIN_NOT_VERIFIED');
      const list = aliases.get(member._id) ?? [];
      if (list.length >= ALIAS_LIMIT) return fail(route, 409, 'ALIAS_LIMIT_REACHED');
      if (inUse(address)) return taken(route, address);
      const alias = { _id: `${member._id}-alias-${list.length + 1}`, address, domain, createdAt: new Date().toISOString() };
      aliases.set(member._id, [...list, alias]);
      return ok(route, alias, {}, 201);
    }
    const aliasOne = /^\/aliases\/([^/]+)$/.exec(rest);
    if (method === 'DELETE' && aliasOne) {
      aliases.set(member._id, (aliases.get(member._id) ?? []).filter((alias) => alias._id !== aliasOne[1]));
      return ok(route, null);
    }
    if (method === 'POST' && rest === '/password-reset') {
      const refused = guarded();
      if (refused) return fail(route, 403, refused);
      if (member.status === 'invited') return fail(route, 409, 'MEMBER_INVITE_PENDING');
      const reset = body as Schemas['AdminPasswordResetDto'];
      member.security = { requirePasswordChange: reset.requireChangeAtNextSignIn, passwordChangedAt: new Date().toISOString() };
      const resetId = reset.mode === 'generate' ? `reset-${member._id}` : null;
      if (resetId) resets.set(resetId, member._id);
      return ok(route, { resetId, ...(resetId ? { password: generatedPassword } : {}), requireChangeAtNextSignIn: reset.requireChangeAtNextSignIn, ...(reset.signOutEverywhere ? { revokedSessions: 2 } : {}) });
    }
    const emailed = /^\/password-reset\/([^/]+)\/email$/.exec(rest);
    if (method === 'POST' && emailed) {
      // A reset's password can be emailed once.
      if (resets.get(emailed[1]!) !== member._id) return fail(route, 401, 'INVALID_TOKEN');
      resets.delete(emailed[1]!);
      if (!member.profile.contact.email) return fail(route, 400, 'VALIDATION_ERROR');
      return ok(route, null);
    }
    if (method === 'PATCH' && rest === '/security') {
      const refused = guarded();
      if (refused) return fail(route, 403, refused);
      member.security.requirePasswordChange = (body as Schemas['UpdateMemberSecurityDto']).requirePasswordChange;
      return ok(route, { requirePasswordChange: member.security.requirePasswordChange });
    }
    if (method === 'POST' && rest === '/sign-out') {
      const refused = guarded();
      if (refused) return fail(route, 403, refused);
      return ok(route, { revokedSessions: 2 });
    }
    const passkey = /^\/passkeys\/([^/]+)$/.exec(rest);
    if (method === 'DELETE' && passkey) {
      if (member.type === 'guest') return fail(route, 403, 'MEMBER_NOT_MANAGED');
      const refused = guarded();
      if (refused) return fail(route, 403, refused);
      const state = securityOf(member);
      if (!state.passkeys.some((key) => key._id === passkey[1])) return fail(route, 404, 'PASSKEY_NOT_FOUND');
      state.passkeys = state.passkeys.filter((key) => key._id !== passkey[1]);
      // As the backend keeps every membership's 2-step snapshot in step with the keys left.
      if (!state.passkeys.length) {
        const methods = (member.twoStep.methods ?? []).filter((one) => one !== 'passkey');
        member.twoStep = { ...member.twoStep, methods, enrolled: methods.length > 0 };
      }
      return route.fulfill({ status: 204 });
    }
    if (method === 'PATCH' && rest === '/recovery') {
      if (member.type === 'guest') return fail(route, 403, 'MEMBER_NOT_MANAGED');
      const refused = guarded();
      if (refused) return fail(route, 403, refused);
      const change = body as { email?: string | null; phone?: string | null };
      if (!('email' in change) && !('phone' in change)) return fail(route, 422, 'VALIDATION_ERROR');
      if (change.email && domainList.some((known) => known.status === 'verified' && change.email!.toLowerCase().endsWith(`@${known.domain}`))) return fail(route, 422, 'VALIDATION_ERROR');
      const state = securityOf(member);
      if ('email' in change) state.recovery.email = change.email ? change.email.toLowerCase() : null;
      if ('phone' in change) state.recovery = { ...state.recovery, phone: change.phone ?? null, phoneVerified: false };
      return ok(route, state.recovery);
    }
    if (method === 'POST' && rest === '/backup-codes') {
      if (member.type === 'guest') return fail(route, 403, 'MEMBER_NOT_MANAGED');
      const refused = guarded();
      if (refused) return fail(route, 403, refused);
      if (!member.twoStep.methods?.includes('totp')) return fail(route, 409, 'TWO_STEP_NOT_ENROLLED');
      securityOf(member).backupCodesRemaining = exampleBackupCodes.length;
      return ok(route, { codes: exampleBackupCodes });
    }
    if (method === 'POST' && rest === '/resend-invite') return ok(route, null);
    return fail(route, 404, 'NOT_FOUND');
  }

  return { calls: api.calls, slot, failNext: api.failNext };
}

/**
 * Opens the Admin console signed in as Amara, at `path` inside her slot (`/` for Home, `/users`, `/users/<id>`),
 * and waits for the page's heading. Mocks the API first; pass `options` to change the workspace.
 */
export async function openAdminConsole(page: Page, path = '/', options: AdminConsoleOptions = {}) {
  const mock = await mockAdminConsole(page, options);
  await page.goto(`${adminConsoleUrl}/u/${mock.slot}${path === '/' ? '/' : path}`);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  return mock;
}
