import type { Page, Route } from '@playwright/test';
import type { AdminDashboard, BillingSummary, MemberAlias, MemberListQuery, Schemas, UpdateMemberBody, WorkspaceDomain, WorkspaceMember, WorkspaceMemberDetails, WorkspaceUnit } from '../../packages/api-client/src/types';
import { amara, audienceStateOf, dashboardOf, deletedPeople, domains, groups, kofiAlias, northwind, people, securityStateOf, units, workspaceOf } from './admin-console-fixtures';
import type { AudienceMemberRef, SecurityState } from './admin-console-fixtures';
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
  /** The workspace's target audiences. The default one and Team managers, as the boards draw them, by default. */
  audiences?: Schemas['TargetAudienceResponseDto'][];
  /** Who is in each audience, by audience id. Team managers' three, as drawn, by default. */
  audienceMembers?: Record<string, AudienceMemberRef[]>;
  /** Addresses that belong to both a person and a group, which adding to an audience refuses as ambiguous. */
  ambiguousAddresses?: string[];
  // --- end target-audiences ---
  // --- units ---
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
    const audienceRead = /^\/v1\/admin\/target-audiences(?:\/([^/]+))?(\/members)?$/.exec(path);
    if (audienceRead) {
      const state = audienceStateOf(page, options);
      const [, id, listing] = audienceRead;
      if (id === 'name-availability') {
        const name = (url.searchParams.get('name') ?? '').trim().toLowerCase();
        return ok(route, state.audiences.some((one) => one.name.toLowerCase() === name) ? { available: false, reason: 'already_taken' } : { available: true });
      }
      const counted = (one: Schemas['TargetAudienceResponseDto']) => ({
        ...one,
        memberCount: one.isDefault ? members.filter((member) => member.type === 'internal' && (member.status === 'active' || member.status === 'invited')).length : (state.members.get(one._id) ?? []).length,
      });
      if (!id) {
        const search = url.searchParams.get('search')?.trim().toLowerCase();
        const { items, meta } = pageOf(state.audiences.filter((one) => !search || one.name.toLowerCase().startsWith(search)).map(counted), url.searchParams);
        return ok(route, items, meta);
      }
      const one = state.audiences.find((known) => known._id === id);
      if (!one) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      if (!listing) return ok(route, counted(one));
      if (one.isDefault) return fail(route, 403, 'TARGET_AUDIENCE_PROTECTED');
      const search = url.searchParams.get('search')?.trim().toLowerCase();
      const rows = (state.members.get(one._id) ?? []).flatMap((ref) => {
        if (ref.kind === 'group') {
          const group = groups.find((known) => known._id === ref.id);
          return group ? [{ _id: group._id, kind: 'group' as 'user' | 'group', name: group.name, email: group.email, photoUrl: null }] : [];
        }
        const member = members.find((known) => known.globalIdentityId === ref.id);
        return member?.person ? [{ _id: ref.id, kind: 'user' as 'user' | 'group', name: member.person.displayName ?? '', email: member.person.email ?? '', photoUrl: null }] : [];
      });
      const { items, meta } = pageOf(rows.filter((row) => !search || row.name.toLowerCase().startsWith(search) || row.email.startsWith(search)), url.searchParams);
      return ok(route, items, meta);
    }
    // --- end target-audiences ---
    // --- units ---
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
    const audienceWrite = /^\/v1\/admin\/target-audiences(?:\/([^/]+))?(\/.*)?$/.exec(path);
    if (audienceWrite) {
      const state = audienceStateOf(page, options);
      const [, id, rest = ''] = audienceWrite;
      const nameTaken = (name: string, except?: string) => state.audiences.some((one) => one._id !== except && one.name.toLowerCase() === name.trim().toLowerCase());
      if (method === 'POST' && !id) {
        const { name, description } = body as Schemas['CreateTargetAudienceDto'];
        if (!name?.trim() || name.length > 40 || (description?.length ?? 0) > 150) return fail(route, 422, 'VALIDATION_ERROR');
        if (nameTaken(name)) return fail(route, 409, 'DUPLICATE_RECORD');
        const made = { _id: `64f000000000000000000b${String(++state.made).padStart(2, '0')}`, tenantId: northwind.tenantId, name: name.trim(), ...(description ? { description } : {}), isDefault: false, memberCount: 0, usedIn: [], createdBy: amara.globalId, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
        state.audiences.push(made);
        return ok(route, made, {}, 201);
      }
      const one = state.audiences.find((known) => known._id === id);
      if (!one) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      if (one.isDefault) return fail(route, 403, 'TARGET_AUDIENCE_PROTECTED');
      const refs = state.members.get(one._id) ?? [];
      const counted = () => ({ ...one, memberCount: (state.members.get(one._id) ?? []).length });
      if (method === 'PATCH' && rest === '') {
        const change = body as Schemas['UpdateTargetAudienceDto'];
        if (change.name !== undefined && (!change.name.trim() || change.name.length > 40)) return fail(route, 422, 'VALIDATION_ERROR');
        if (change.name && nameTaken(change.name, one._id)) return fail(route, 409, 'DUPLICATE_RECORD');
        if (change.name !== undefined) one.name = change.name.trim();
        if (change.description !== undefined) one.description = change.description;
        return ok(route, counted());
      }
      const app = /^\/apps\/(drive|chat)$/.exec(rest);
      if (method === 'PUT' && app) {
        const on = (body as Schemas['SetAudienceAppDto']).on;
        const name = app[1] as 'drive' | 'chat';
        one.usedIn = on ? [...new Set([...one.usedIn, name])] : one.usedIn.filter((known) => known !== name);
        return ok(route, counted());
      }
      if (method === 'DELETE' && rest === '') {
        if (one.usedIn.length) return fail(route, 409, 'TARGET_AUDIENCE_IN_USE', { apps: one.usedIn });
        state.audiences = state.audiences.filter((known) => known._id !== one._id);
        state.members.delete(one._id);
        return ok(route, null);
      }
      if (method === 'POST' && (rest === '/members' || rest === '/members/bulk-remove')) {
        const emails = (body as Schemas['AddMembersDto']).members.map((member) => member.email.toLowerCase());
        if (!emails.length || emails.length > 50) return fail(route, 422, 'VALIDATION_ERROR');
        const resolve = (email: string): AudienceMemberRef | { problem: string } => {
          const person = members.find((member) => member.person?.email?.toLowerCase() === email && member.status !== 'removed');
          const group = groups.find((known) => known.email.toLowerCase() === email);
          if (options.ambiguousAddresses?.includes(email) || (person && group)) return { problem: 'ambiguous' };
          if (group) return { kind: 'group', id: group._id };
          if (!person) return { problem: 'unknown' };
          if (person.status !== 'active') return { problem: 'inactive' };
          if (person.type === 'guest') return { problem: 'guest' };
          return { kind: 'user', id: person.globalIdentityId };
        };
        const resolved = emails.map((email) => ({ email, ref: resolve(email) }));
        const subject = (ref: AudienceMemberRef) => (ref.kind === 'user' ? `user:${ref.id}` : `group:${ref.id}#member`);
        const has = (ref: AudienceMemberRef) => refs.some((known) => known.kind === ref.kind && known.id === ref.id);
        if (rest === '/members/bulk-remove') {
          const found = resolved.filter((one): one is { email: string; ref: AudienceMemberRef } => 'kind' in one.ref && has(one.ref));
          state.members.set(one._id, refs.filter((known) => !found.some((gone) => gone.ref.kind === known.kind && gone.ref.id === known.id)));
          return ok(route, { removed: found.map((gone) => ({ email: gone.email, subject: subject(gone.ref) })), notMember: emails.filter((email) => !found.some((gone) => gone.email === email)) });
        }
        const refused = (problem: string) => resolved.filter((one) => 'problem' in one.ref && one.ref.problem === problem).map((one) => one.email);
        if (refused('ambiguous').length) return fail(route, 400, 'TARGET_AUDIENCE_AMBIGUOUS_EMAIL');
        if (refused('inactive').length) return fail(route, 400, 'TARGET_AUDIENCE_MEMBER_NOT_IN_TENANT');
        if (refused('guest').length) return fail(route, 422, 'TARGET_AUDIENCE_GUEST_NOT_ALLOWED', { emails: refused('guest') });
        if (refused('unknown').length) return fail(route, 400, 'TARGET_AUDIENCE_MEMBERS_NOT_FOUND');
        const fresh = resolved.filter((one): one is { email: string; ref: AudienceMemberRef } => 'kind' in one.ref && !has(one.ref));
        state.members.set(one._id, [...refs, ...fresh.map((added) => added.ref)]);
        return ok(route, { added: fresh.map((added) => ({ email: added.email, subject: subject(added.ref) })), alreadyMember: emails.filter((email) => !fresh.some((added) => added.email === email)) });
      }
      return fail(route, 404, 'NOT_FOUND');
    }
    // --- end target-audiences ---
    // --- units ---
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
