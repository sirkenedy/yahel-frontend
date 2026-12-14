import type { Page, Route } from '@playwright/test';
import type { AdminDashboard, BillingSummary, GuestInviteSource, MemberAlias, MemberListQuery, Schemas, UpdateMemberBody, WorkspaceDomain, WorkspaceMember, WorkspaceMemberDetails, WorkspaceUnit } from '../../packages/api-client/src/types';
import { amara, audienceStateOf, boardGroups, boardSeats, dashboardOf, deletedPeople, domains, groupPresets, groups, guestAddressOf, ifeGuest, kofiAlias, northwind, people, platformDomain, securityStateOf, units, workspaceOf, yahelAccounts } from './admin-console-fixtures';
import type { AudienceMemberRef, GroupSeat, SecurityState } from './admin-console-fixtures';
import { mockApi, requestId } from './api';
import { mockDirectorySettings, withDirectorySettings } from './admin-directory-settings';
import type { DirectorySettingsDataset } from './admin-directory-settings';
import { mockResources } from './admin-resources';
import type { ResourcesDataset } from './admin-resources';
import type { MockApi } from './api';

/** The Admin console is served by its own preview server (see playwright.config.ts); `ADMIN_CONSOLE_URL` points the tests at another, as when :4177 is taken. */
export const adminConsoleUrl = process.env.ADMIN_CONSOLE_URL ?? 'http://localhost:4177';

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
  /** The organisation's groups; the prototype's five by default. Their counts follow `groupSeats`. */
  groups?: Schemas['GroupResponseDto'][];
  /** Who is in each group, by group id; the boards' members by default. */
  groupSeats?: Record<string, GroupSeat[]>;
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
  /** The units the server refuses to delete as not empty, with what it says is left, by unit id; otherwise it counts what is in them. */
  unitsNotEmpty?: Record<string, { people: number; subUnits: { _id: string; name: string }[] }>;
  // --- end units ---
  // --- members unit move ---
  // --- end members unit move ---
  // --- guests ---
  /** Whether the organisation lets admins invite guests (`members.guests.allowed`); on by default. */
  guestsAllowed?: boolean;
  /** How many guests the organisation may have, active, invited and suspended; 5 for each paid seat (`seatLimit`) by default. Each address past it is refused as `limit_reached`. */
  guestLimit?: number;
  /** Guests another invitation made at the same moment, seen only when the count is taken again under the seat lock: past the limit, the whole request is refused with 402 `GUEST_LIMIT_REACHED`. */
  guestLimitRace?: number;
  /** The acting administrator hasn't confirmed their second step, so inviting is refused with `MFA_REQUIRED`. */
  guestInviteNeedsSecondStep?: boolean;
  /** Domains other organisations have verified: an address there is refused as `other_organisation`. brightlaw.example by default. */
  otherOrganisationDomains?: string[];
  // --- end guests ---
  // --- resources ---
  /** Buildings and resources: the board's two buildings by default, the thirty-building bank, or none yet. */
  resources?: ResourcesDataset;
  /** Abuja hub has no address (board 27). */
  resourcesMissingAddress?: boolean;
  /** `missing`: the building upload and download answer 404, as the backend does until they ship. */
  buildingLists?: 'planned' | 'missing';
  // --- end resources ---
  // --- directory settings ---
  /** Directory settings: the boards' organisation, the bank (30 units, 25 groups, 100 directories) or one with no directories. Set it to open Directory settings: Design and Lagos office are then security groups. */
  directorySettings?: DirectorySettingsDataset;
  // --- end directory settings ---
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

/** A date range as the backend's `buildDateRangeFilter`: whole days, and only when both ends are sent. */
const inDays = (value: string | null | undefined, from: string | null, to: string | null) =>
  !from || !to || (!!value && value >= `${from.slice(0, 10)}T00:00:00.000Z` && value <= `${to.slice(0, 10)}T23:59:59.999Z`);

/**
 * `GET /admin/members` as the backend filters, sorts and pages it. Without `status`, removed people are left out. The
 * search is part of the name or the address; one with an `@` is also tried with it as `_`, which finds a guest's real
 * email inside their guest ID.
 */
function listMembers(all: readonly WorkspaceMemberDetails[], unitList: readonly WorkspaceUnit[], query: URLSearchParams) {
  const search = query.get('search')?.toLowerCase();
  const terms = !search ? [] : search.includes('@') ? [search, search.replace('@', '_')] : [search];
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
    .filter((member) => !terms.length || [member.person?.displayName, member.person?.email].some((field) => terms.some((term) => field?.toLowerCase().includes(term))))
    .filter((member) => inDays(member.createdAt, query.get('createdFrom'), query.get('createdTo')) && inDays(member.lastSignInAt, query.get('lastSignInFrom'), query.get('lastSignInTo')))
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
export async function mockAdminConsole(page: Page, given: AdminConsoleOptions = {}): Promise<AdminConsoleMock> {
  // --- directory settings ---
  const options = withDirectorySettings(given);
  // --- end directory settings ---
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
  /** The backend's `assertOrganisationOwned`: a guest account is the organisation's; a guest from before guest IDs signs in with their own account. */
  const ownedHere = (member: WorkspaceMemberDetails) => member.type !== 'guest' || member.person?.accountType === 'guest';
  /** A page of one person's keys or devices, as the backend pages them. */
  const pageOf = <T,>(items: T[], query: URLSearchParams) => {
    const limit = Number(query.get('limit') ?? DEFAULT_LIMIT);
    const page = Math.max(1, Number(query.get('page') ?? 1));
    const totalPages = Math.max(1, Math.ceil(items.length / limit));
    return { items: items.slice((page - 1) * limit, page * limit), meta: { page, limit, total: items.length, totalPages, nextPage: page < totalPages ? page + 1 : null, previousPage: page > 1 ? page - 1 : null } };
  };
  let made = 0;
  let passwords = 0;
  /** Every create and send issues a new one, as the backend does. */
  const temporaryPassword = () => `Temp-${String(++passwords).padStart(4, '0')}-Pw`;
  const domainList = options.domains ?? domains;
  const unitList = (options.units ?? Object.values(units)).map((unit) => ({ ...unit, memberCount: members.filter((member) => member.status !== 'removed' && (member.ouPath ?? '/') === unit.path).length }));

  // --- groups ---
  const groupState: Schemas['GroupResponseDto'][] = structuredClone(options.groups ?? boardGroups);
  const seats = new Map<string, GroupSeat[]>(Object.entries(structuredClone(options.groupSeats ?? boardSeats)));
  let madeGroups = 50;
  /** A seat as the members routes answer it, with the person or group it names. */
  const memberRow = (seat: GroupSeat) => {
    const [kind, rest] = seat.subject.split(/:(.*)/s) as ['user' | 'external' | 'group', string];
    if (kind === 'user') {
      const person = members.find((one) => one.globalIdentityId === rest);
      return { subject: seat.subject, kind, memberId: person?._id ?? null, name: person?.person?.displayName ?? null, email: person?.person?.email ?? null, role: seat.role, isExternal: person?.type === 'guest', isFormerMember: !person || person.status === 'removed', delivery: seat.delivery };
    }
    if (kind === 'group') {
      const nested = groupState.find((one) => `${one._id}#member` === rest);
      return { subject: seat.subject, kind, memberId: null, name: nested?.name ?? null, email: nested?.email ?? null, role: seat.role, isExternal: false, isFormerMember: false, delivery: seat.delivery };
    }
    return { subject: seat.subject, kind, memberId: null, name: null, email: rest, role: seat.role, isExternal: true, isFormerMember: false, delivery: seat.delivery };
  };
  /** Everyone in a group, directly or through the groups inside it, each with the group they came through. */
  const everyoneIn = (groupId: string, seen: string[] = []): { seat: GroupSeat; via: { _id: string; name: string } | null }[] => {
    const out: { seat: GroupSeat; via: { _id: string; name: string } | null }[] = [];
    for (const seat of seats.get(groupId) ?? []) {
      if (!seat.subject.startsWith('group:')) {
        out.push({ seat, via: null });
        continue;
      }
      const nestedId = seat.subject.slice(6, -7);
      const nested = groupState.find((one) => one._id === nestedId);
      if (!nested || seen.includes(nestedId)) continue;
      for (const inner of everyoneIn(nestedId, [...seen, groupId])) if (!out.some((one) => one.seat.subject === inner.seat.subject)) out.push({ seat: { ...inner.seat, role: 'member' }, via: inner.via ?? { _id: nested._id, name: nested.name } });
    }
    return out;
  };
  const counted = (group: Schemas['GroupResponseDto']) => {
    const rows = (seats.get(group._id) ?? []).map(memberRow);
    return { ...group, memberCount: rows.length, externalCount: rows.filter((row) => row.isExternal).length };
  };
  const groupList = () => groupState.map(counted);
  /** Who holds an address: a group, a person or alias, or nobody. */
  const addressHolder = (address: string) => (groupState.some((one) => one.email === address) ? 'group' : inUse(address) ? 'person' : null);
  const typeOfGroup = (group: Schemas['GroupResponseDto']) => {
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    for (const [type, known] of Object.entries(groupPresets)) if (known.joinPolicy === group.joinPolicy && !group.allowExternalMembers && same(known.accessSettings, group.accessSettings)) return type as Schemas['GroupResponseDto']['accessType'];
    return 'custom';
  };
  // --- end groups ---

  // --- guests ---
  // The backend's `shapeMembers`: a guest's row carries their guest ID (`guestAddress`, which is also `person.email`), their
  // real email worked out from it, who invited them (`MemberRef`) and the product they were invited from.
  const guestIds = new Map<string, { guestAddress: string | null; realEmail: string | null; invitedBy: string | null; inviteSource: GuestInviteSource | null }>();
  /** A member as `MemberRef` names them, a former member too (CLAUDE.md §16 on the backend). */
  const memberRefOf = (memberId: string | null) => {
    if (!memberId) return null;
    const one = members.find((known) => known._id === memberId);
    return { memberId, isFormerMember: !one || one.status === 'removed', displayName: one?.person?.displayName ?? null, email: one?.person?.email ?? null };
  };
  let madeGuests = 0;
  /** The backend's `guestRealEmail`: a guest ID's last `_` before the `@` was the real email's `@`. */
  const realEmailIn = (address: string) => {
    const at = address.lastIndexOf('@');
    const local = address.slice(0, at);
    const split = local.lastIndexOf('_');
    return at < 0 || split < 1 || !address.slice(at + 1).endsWith(`.guest.${platformDomain}`) ? null : `${local.slice(0, split)}@${local.slice(split + 1)}`.toLowerCase();
  };
  /**
   * A guest's guest ID, real email and invitation. A guest account (`accountType: guest`) signs in with its guest ID,
   * its `person.email`; a guest from before guest IDs has none (`null`), and their `person.email` is their real email.
   */
  const guestIdOf = (member: WorkspaceMemberDetails) => {
    if (!guestIds.has(member._id)) {
      const address = member.person?.email ?? null;
      const realEmail = address ? realEmailIn(address) : null;
      // The Guests board: Ife was invited by Kofi from Chat; a guest from before guest IDs has no inviter on record.
      const inviter = realEmail ? (member._id === ifeGuest._id ? { invitedBy: people.kofi._id, inviteSource: 'chat' as const } : { invitedBy: people.amara._id, inviteSource: 'platform' as const }) : { invitedBy: null, inviteSource: null };
      guestIds.set(member._id, { guestAddress: realEmail ? address : null, realEmail: realEmail ?? address, ...inviter });
    }
    return guestIds.get(member._id)!;
  };
  // Deleting keeps someone for 20 days with the status they had; restoring puts it back.
  const removedFrom = new Map<string, WorkspaceMemberDetails['status']>();
  const restoreRefusalOf = (memberId: string) => {
    const member = members.find((known) => known._id === memberId);
    if (!member || member.status !== 'removed') return 'VALIDATION_ERROR';
    if (!member.restorableUntil || new Date(member.restorableUntil) < new Date()) return 'MEMBER_RESTORE_EXPIRED';
    return null;
  };
  const restoreMember = (memberId: string) => {
    const member = members.find((known) => known._id === memberId)!;
    Object.assign(member, { status: removedFrom.get(memberId) ?? 'active', removedAt: null, restorableUntil: null });
    return member;
  };
  /** A member as the members list, one member and the export answer them: a guest's row with its guest fields. */
  const shaped = (member: WorkspaceMemberDetails): WorkspaceMemberDetails => {
    if (member.type !== 'guest') return member;
    const ids = guestIdOf(member);
    return { ...member, ...ids, invitedBy: memberRefOf(ids.invitedBy) };
  };
  const guestCell = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  // --- end guests ---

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
    if (request.method() === 'POST' && path === '/v1/admin/members/bulk-restore') {
      const { memberIds } = body as Schemas['BulkRestoreMembersDto'];
      const failed = memberIds.flatMap((memberId) => {
        const code = restoreRefusalOf(memberId);
        return code ? [{ memberId, code }] : [];
      });
      const succeeded = memberIds.filter((id) => !failed.some((one) => one.memberId === id));
      for (const id of succeeded) restoreMember(id);
      return ok(route, { succeeded, failed });
    }
    const restoring = /^\/v1\/admin\/members\/([^/]+)\/restore$/.exec(path);
    if (request.method() === 'POST' && restoring) {
      const code = restoreRefusalOf(restoring[1]!);
      return code ? fail(route, code === 'VALIDATION_ERROR' ? 422 : code === 'MEMBER_RESTORE_EXPIRED' ? 410 : 402, code) : ok(route, restoreMember(restoring[1]!));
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

    // Each module's reads, in its own section.
    // --- groups ---
    if (path === '/v1/admin/groups') {
      const search = url.searchParams.get('search')?.toLowerCase();
      const labels = csv(url.searchParams.get('labels'));
      const external = url.searchParams.get('hasExternal');
      const found = groupList()
        .filter((one) => !search || one.name.toLowerCase().includes(search) || one.emailLocalPart.includes(search))
        .filter((one) => !labels.length || labels.some((label) => (one.labels as string[]).includes(label)))
        .filter((one) => external === null || (one.externalCount > 0) === flag(external, false));
      const { items, meta } = pageOf(found, url.searchParams);
      return ok(route, items, meta);
    }
    if (path === '/v1/admin/groups/email-availability') {
      const address = `${url.searchParams.get('local')}@${url.searchParams.get('domain')}`.toLowerCase();
      if (!verified(url.searchParams.get('domain') ?? '')) return ok(route, { available: false, reason: 'domain_not_verified' });
      return ok(route, addressHolder(address) ? { available: false, reason: 'already_taken' } : { available: true });
    }
    const groupRead = /^\/v1\/admin\/groups\/([^/]+)(\/members(?:\/([^/]+)\/membership)?)?$/.exec(path);
    if (groupRead) {
      const found = groupList().find((one) => one._id === groupRead[1]);
      if (!found) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      if (!groupRead[2]) return ok(route, found);
      if (groupRead[3]) {
        const member = members.find((one) => one._id === groupRead[3]);
        if (!member) return fail(route, 404, 'RESOURCE_NOT_FOUND');
        const scope = url.searchParams.get('scope') ?? 'all';
        const hit = everyoneIn(found._id).find((one) => one.seat.subject === `user:${member.globalIdentityId}` && (scope === 'all' || !one.via));
        return ok(route, hit ? { isMember: true, how: hit.via ? { via: hit.via } : 'direct', role: hit.via ? 'member' : hit.seat.role } : { isMember: false, how: null, role: null });
      }
      const query = url.searchParams;
      const search = query.get('search')?.toLowerCase();
      const rows = (query.get('scope') === 'all' ? everyoneIn(found._id) : (seats.get(found._id) ?? []).map((seat) => ({ seat, via: null }))).map(({ seat, via }) => ({ ...memberRow(seat), ...(query.get('scope') === 'all' ? { via } : {}) }));
      const searched = rows.filter((row) => !search || [row.name, row.email].some((field) => field?.toLowerCase().includes(search))).sort((a, b) => (a.name ?? a.email ?? '').localeCompare(b.name ?? b.email ?? ''));
      const counts = { all: searched.length, owners: searched.filter((row) => row.role === 'owner').length, managers: searched.filter((row) => row.role === 'manager').length, members: searched.filter((row) => row.role === 'member').length, external: searched.filter((row) => row.isExternal).length, groups: searched.filter((row) => row.kind === 'group').length };
      const role = query.get('role');
      const kind = query.get('kind');
      const external = query.get('isExternal');
      const filtered = searched.filter((row) => (!role || row.role === role) && (!kind || row.kind === kind) && (external === null || row.isExternal === flag(external, false)));
      const { items, meta } = pageOf(filtered, query);
      return ok(route, items, { ...meta, counts });
    }
    const personGroups = /^\/v1\/admin\/members\/([^/]+)\/groups$/.exec(path);
    if (personGroups) {
      const member = members.find((one) => one._id === personGroups[1]);
      if (!member) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      const deep = url.searchParams.get('scope') === 'all';
      const items = groupList().flatMap((one) => {
        const hit = everyoneIn(one._id).find((row) => row.seat.subject === `user:${member.globalIdentityId}` && (deep || !row.via));
        return hit ? [{ group: { _id: one._id, name: one.name, email: one.email }, how: hit.via ? { via: hit.via } : 'direct', role: hit.via ? 'member' : hit.seat.role }] : [];
      });
      const page = pageOf(items, url.searchParams);
      return ok(route, page.items, page.meta);
    }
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

    // --- guests ---
    if (path === '/v1/admin/members/export') {
      // The members list's filters, streamed in the backend's `MEMBER_EXPORT_COLUMNS`; a guest ID only on guest rows.
      const query = new URLSearchParams(url.searchParams);
      for (const paging of ['page', 'limit', 'cursor', 'paginationMode']) query.delete(paging);
      query.set('limit', String(Math.max(1, members.length)));
      const rows = listMembers(members.map(shaped), unitList, query).items;
      const ref = (one: WorkspaceMember) => (typeof one.invitedBy === 'object' ? one.invitedBy : memberRefOf(one.invitedBy ?? null));
      const lines = [
        ['First name', 'Last name', 'Guest ID', 'Email', 'Status', 'Last signed in', 'Added', 'Invited by'],
        ...rows.map((one) => [one.person?.firstName ?? '', one.person?.lastName ?? '', one.guestAddress ?? '', one.realEmail ?? one.person?.email ?? '', one.status, one.lastSignInAt ?? '', one.createdAt ?? '', ref(one)?.displayName ?? ref(one)?.email ?? '']),
      ];
      const name = `members-${new Date().toISOString().slice(0, 10)}.csv`;
      // The backend's CORS lists Content-Disposition in its exposed headers, so the browser reads the file name.
      const exposed = { 'Access-Control-Allow-Origin': route.request().headers()['origin'] ?? '*', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Expose-Headers': 'X-Request-Id, Retry-After, Content-Disposition' };
      return route.fulfill({ status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store', ...exposed }, body: `\uFEFF${lines.map((line) => `${line.map(guestCell).join(',')}\r\n`).join('')}` });
    }
    // --- end guests ---

    if (path === '/v1/admin/members') {
      if (Number(url.searchParams.get('limit') ?? DEFAULT_LIMIT) > MAX_LIMIT) return fail(route, 422, 'VALIDATION_ERROR');
      const { items, meta } = listMembers(members.map(shaped), unitList, url.searchParams);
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
      if (!ownedHere(member)) return fail(route, 403, 'MEMBER_NOT_MANAGED');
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
      const member = members.find((known) => known._id === one[1]);
      return member ? ok(route, shaped(member)) : fail(route, 404, 'RESOURCE_NOT_FOUND');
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
        return { email, memberId, temporaryPassword: temporaryPassword(), ou: { _id: unit._id, name: unit.name }, sentTo: one.sendTo ?? null };
      });
      return ok(route, { items }, {}, 201);
    }
    const instructions = /^\/v1\/admin\/members\/([^/]+)\/sign-in-instructions$/.exec(path);
    if (method === 'POST' && instructions) {
      const { sendTo } = body as Schemas['SendSignInInstructionsDto'];
      const member = members.find((one) => one._id === instructions[1]);
      if (!member) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      // As the backend: they can't read mail on the organisation's own domains before they sign in.
      if (verified(sendTo.slice(sendTo.lastIndexOf('@') + 1).toLowerCase())) return fail(route, 422, 'VALIDATION_ERROR', { field: 'sendTo' });
      member.inviteSentTo = sendTo;
      return ok(route, { sentTo: sendTo, temporaryPassword: temporaryPassword() });
    }

    // Each module's writes, in its own section.
    // --- groups ---
    if (method === 'POST' && path === '/v1/admin/groups') {
      const made = body as Schemas['CreateGroupDto'];
      const email = `${made.emailLocalPart}@${made.emailDomain}`.toLowerCase();
      if (!verified(made.emailDomain)) return fail(route, 422, 'VALIDATION_ERROR');
      const holder = addressHolder(email);
      if (holder) return fail(route, 409, holder === 'group' ? 'DUPLICATE_RECORD' : 'ADDRESS_UNAVAILABLE');
      const security = (made.labels ?? []).includes('security');
      if (security && made.allowExternalMembers) return fail(route, 409, 'GROUP_SECURITY_BLOCKED', { externalCount: 0, allowExternalMembers: true });
      const settings = (made.accessSettings as unknown as Schemas['GroupResponseDto']['accessSettings']) ?? structuredClone(groupPresets.public.accessSettings);
      const group: Schemas['GroupResponseDto'] = { _id: `64f0000000000000000007${String(++madeGroups).padStart(2, '0')}`, tenantId: northwind.tenantId, name: made.name, emailLocalPart: made.emailLocalPart.toLowerCase(), emailDomain: made.emailDomain, email, description: made.description, labels: made.labels ?? ['mailing'], accessSettings: settings, joinPolicy: made.joinPolicy ?? 'anyone_can_join', allowExternalMembers: Boolean(made.allowExternalMembers), allowUserInviteExternal: Boolean(made.allowUserInviteExternal), accessType: 'custom', createdBy: amara.globalId, memberCount: 0, externalCount: 0 };
      group.accessType = typeOfGroup(group);
      groupState.push(group);
      seats.set(group._id, (made.owners ?? []).flatMap((id) => {
        const owner = members.find((one) => one._id === id);
        return owner ? [{ subject: `user:${owner.globalIdentityId}`, role: owner.type === 'guest' ? ('manager' as const) : ('owner' as const), delivery: 'each' as const }] : [];
      }));
      return ok(route, counted(group), {}, 201);
    }
    const groupWrite = /^\/v1\/admin\/groups\/([^/]+)(\/access-settings|\/members(?:\/bulk-remove|\/([^/]+))?)?$/.exec(path);
    if (groupWrite) {
      const group = groupState.find((one) => one._id === groupWrite[1]);
      if (!group) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      const part = groupWrite[2] ?? '';
      const list = seats.get(group._id) ?? [];
      if (method === 'DELETE' && !part) {
        groupState.splice(groupState.indexOf(group), 1);
        seats.delete(group._id);
        for (const [id, rows] of seats) seats.set(id, rows.filter((seat) => seat.subject !== `group:${group._id}#member`));
        return ok(route, null);
      }
      if (method === 'PATCH' && !part) {
        const change = body as Schemas['UpdateGroupDto'];
        const addsSecurity = change.labels?.includes('security') && !group.labels.includes('security');
        if (addsSecurity && (counted(group).externalCount > 0 || group.allowExternalMembers)) return fail(route, 409, 'GROUP_SECURITY_BLOCKED', { externalCount: counted(group).externalCount, allowExternalMembers: group.allowExternalMembers });
        if (change.name !== undefined) group.name = change.name;
        if (change.description !== undefined) group.description = change.description;
        if (change.labels) group.labels = [...new Set([...change.labels, ...(group.labels.includes('security') ? (['security'] as const) : [])])];
        if (addsSecurity) for (const key of Object.keys(group.accessSettings) as (keyof typeof groupPresets.public.accessSettings)[]) if (key !== 'contactOwners') (group.accessSettings as unknown as typeof groupPresets.public.accessSettings)[key].external = false;
        group.accessType = typeOfGroup(group);
        return ok(route, counted(group));
      }
      if (method === 'PATCH' && part === '/access-settings') {
        const change = body as Schemas['UpdateAccessSettingsDto'];
        Object.assign(group, { accessSettings: change.accessSettings, joinPolicy: change.joinPolicy, allowExternalMembers: change.allowExternalMembers, allowUserInviteExternal: Boolean(change.allowExternalMembers && change.allowUserInviteExternal) });
        group.accessType = typeOfGroup(group);
        return ok(route, counted(group));
      }
      if (method === 'POST' && part === '/members') {
        const asked = (body as Schemas['AddGroupMembersDto']).members;
        const dryRun = new URL(route.request().url()).searchParams.get('dryRun') === 'true';
        const answer = { dryRun, added: [] as object[], alreadyMember: [] as string[], skipped: [] as { email: string; reason: string }[] };
        const adding: GroupSeat[] = [];
        for (const one of asked) {
          const email = one.email.toLowerCase();
          const person = members.find((member) => member.person?.email === email && member.status !== 'removed');
          const nested = groupState.find((other) => other.email === email);
          const subject = person ? `user:${person.globalIdentityId}` : nested ? `group:${nested._id}#member` : `external:${email}`;
          const outside = person ? person.type === 'guest' : !nested;
          if (list.some((seat) => seat.subject === subject)) answer.alreadyMember.push(email);
          else if (!person && !nested && email.endsWith(`@${northwind.domain}`)) answer.skipped.push({ email, reason: 'NOT_FOUND' });
          else if (outside && group.labels.includes('security')) answer.skipped.push({ email, reason: 'SECURITY_GROUP_INTERNAL_ONLY' });
          else if (outside && !group.allowExternalMembers) answer.skipped.push({ email, reason: 'EXTERNAL_NOT_ALLOWED' });
          else {
            const role = !person ? 'member' : person.type === 'guest' && one.role === 'owner' ? 'manager' : (one.role ?? 'member');
            adding.push({ subject, role, delivery: 'each' });
            answer.added.push({ email, subject, kind: person ? 'user' : nested ? 'group' : 'external', role, isExternal: outside, delivery: 'each' });
          }
        }
        if (!dryRun) seats.set(group._id, [...list, ...adding]);
        return ok(route, answer);
      }
      if (method === 'POST' && part === '/members/bulk-remove') {
        const subjects = (body as Schemas['RemoveGroupMembersDto']).subjects;
        seats.set(group._id, list.filter((seat) => !subjects.includes(seat.subject)));
        return ok(route, { removed: subjects.filter((one) => list.some((seat) => seat.subject === one)), notMember: subjects.filter((one) => !list.some((seat) => seat.subject === one)) });
      }
      if (method === 'PATCH' && groupWrite[3]) {
        const seat = list.find((one) => one.subject === decodeURIComponent(groupWrite[3]!));
        if (!seat) return fail(route, 404, 'RESOURCE_NOT_FOUND');
        const change = body as Schemas['UpdateGroupMemberDto'];
        const row = memberRow(seat);
        if (change.role) seat.role = row.kind === 'user' && row.isExternal && change.role === 'owner' ? 'manager' : change.role;
        if (change.delivery) seat.delivery = change.delivery;
        return ok(route, memberRow(seat));
      }
      return fail(route, 404, 'NOT_FOUND');
    }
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
    // --- member groups ---
    const memberGroups = /^\/v1\/admin\/members\/([^/]+)\/groups$/.exec(path);
    if (method === 'PUT' && memberGroups) {
      const one = members.find((known) => known._id === memberGroups[1] && known.status !== 'removed');
      if (!one) return fail(route, 404, 'RESOURCE_NOT_FOUND');
      const subject = `user:${one.globalIdentityId}`;
      const guest = one.type === 'guest';
      // As the backend saves the set: unknown groups, then guests, both before anything changes.
      const asked = new Map((body as { groups: { groupId: string; role: GroupSeat['role'] }[] }).groups.map((want) => [want.groupId, guest && want.role === 'owner' ? 'manager' : want.role] as const));
      const unknownGroupIds = [...asked.keys()].filter((id) => !groupState.some((known) => known._id === id));
      if (unknownGroupIds.length) return fail(route, 422, 'VALIDATION_ERROR', { unknownGroupIds });
      const seatIn = (groupId: string) => (seats.get(groupId) ?? []).find((seat) => seat.subject === subject);
      const refusedGroupIds = guest ? [...asked.keys()].filter((id) => !seatIn(id) && groupState.some((known) => known._id === id && (known.labels.includes('security') || !known.allowExternalMembers))) : [];
      if (refusedGroupIds.length) return fail(route, 422, 'VALIDATION_ERROR', { refusedGroupIds });
      for (const known of groupState) {
        const list = seats.get(known._id) ?? [];
        const seat = seatIn(known._id);
        const role = asked.get(known._id);
        if (seat && !role) list.splice(list.indexOf(seat), 1);
        else if (seat && role) seat.role = role;
        else if (role) list.push({ subject, role, delivery: 'each' });
        seats.set(known._id, list);
      }
      const items = groupState.filter((known) => asked.has(known._id)).sort((x, y) => x.name.localeCompare(y.name)).map((known) => ({ group: { _id: known._id, name: known.name, email: known.email }, how: 'direct', role: asked.get(known._id) }));
      return ok(route, { items });
    }
    // --- end member groups ---

    // --- guests ---
    if (method === 'POST' && path === '/v1/admin/members/guests/invite') {
      // As the backend's route: the acting administrator's second step (MfaRequiredGuard), then the body, then a verified domain.
      if (options.guestInviteNeedsSecondStep) return fail(route, 403, 'MFA_REQUIRED');
      const asked = (body as { guests?: unknown } | null)?.guests;
      const note = (body as { note?: unknown } | null)?.note;
      if (note !== undefined && (typeof note !== 'string' || note.length > 500)) return fail(route, 400, 'VALIDATION_ERROR', { validationErrors: ['note must be at most 500 characters'] });
      const valid = Array.isArray(asked) && asked.length >= 1 && asked.length <= 50 && asked.every((one) => typeof (one as { email?: unknown })?.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((one as { email: string }).email));
      if (!valid) return fail(route, 400, 'VALIDATION_ERROR', { validationErrors: ['guests must contain 1 to 50 valid email addresses'] });
      if (!domainList.some((known) => known.status === 'verified')) return fail(route, 422, 'DOMAIN_NOT_VERIFIED');
      // Lowercased and each once, keeping the first name given for an address.
      const unique = new Map<string, { email: string; firstName?: string; lastName?: string }>();
      for (const one of asked as { email: string; firstName?: string; lastName?: string }[]) {
        const email = one.email.trim().toLowerCase();
        if (!unique.has(email)) unique.set(email, { ...one, email });
      }
      // In the backend's order: our domains, another organisation's, an account at the address (a member, else external),
      // invitations off, already a guest, then the allowance, which counts active, invited and suspended guests.
      const limit = options.guestLimit ?? (options.seatLimit ?? SEAT_LIMIT) * 5;
      const holding = () => members.filter((member) => member.type === 'guest' && member.status !== 'removed').length;
      let remaining = Math.max(0, limit - holding());
      const answers = [...unique.values()].map((one) => {
        const { email } = one;
        const domain = email.slice(email.lastIndexOf('@') + 1);
        if (domainList.some((known) => known.status === 'verified' && domain === known.domain)) return { one, answer: { email, result: 'refused', reason: 'own_domain' } };
        if ((options.otherOrganisationDomains ?? ['brightlaw.example']).includes(domain)) return { one, answer: { email, result: 'refused', reason: 'other_organisation' } };
        // An account's address is its `person.email`: a guest from before guest IDs has their real email there, so they answer as external.
        const account = members.find((member) => member.person?.email?.toLowerCase() === email);
        if (account && account.type === 'internal' && account.status !== 'removed') return { one, answer: { email, result: 'refused', reason: 'is_member' } };
        if (account || yahelAccounts.includes(email)) return { one, answer: { email, result: 'external' } };
        if (options.guestsAllowed === false) return { one, answer: { email, result: 'refused', reason: 'guests_disabled' } };
        const already = members.find((member) => member.type === 'guest' && member.status !== 'removed' && member.person?.email === guestAddressOf(email));
        if (already) return { one, answer: { email, result: 'guest', status: 'already_guest', memberId: already._id, identityId: already.globalIdentityId, guestAddress: guestAddressOf(email) } };
        if (remaining <= 0) return { one, answer: { email, result: 'refused', reason: 'limit_reached' } };
        remaining -= 1;
        return { one, answer: null };
      });
      const requested = answers.filter(({ answer }) => !answer).length;
      const used = holding() + (options.guestLimitRace ?? 0);
      if (requested && used + requested > limit) return fail(route, 402, 'GUEST_LIMIT_REACHED', { limit, used, requested });
      const guestsUnit = unitList.find((unit) => unit.isGuest) ?? units.guests;
      const items = answers.map(({ one, answer }) => {
        if (answer) return answer;
        const { email } = one;
        const memberId = `64f0000000000000000008${String(++madeGuests).padStart(2, '0')}`;
        const identityId = `64f0000000000000000007${String(madeGuests).padStart(2, '0')}`;
        const guestAddress = guestAddressOf(email);
        const at = new Date().toISOString();
        const name = [one.firstName, one.lastName].filter(Boolean).join(' ');
        members.push({
          ...structuredClone(ifeGuest),
          _id: memberId,
          globalIdentityId: identityId,
          ouPath: guestsUnit.path,
          ou: { _id: guestsUnit._id, name: guestsUnit.name, path: guestsUnit.path },
          person: { displayName: name || email, firstName: one.firstName ?? null, lastName: one.lastName ?? null, email: guestAddress, photoUrl: null, accountType: 'guest' },
          inviteSentTo: email,
          createdAt: at,
          updatedAt: at,
        });
        guestIds.set(memberId, { guestAddress, realEmail: email, invitedBy: people.amara._id, inviteSource: 'platform' });
        return { email, result: 'guest', status: 'invited', memberId, identityId, guestAddress };
      });
      return ok(route, { items }, {}, 201);
    }
    // A guest's suspend, restore, removal and cancelled invitation, on the member routes, as the plan reuses them.
    const guestLife = /^\/v1\/admin\/members\/([^/]+)(\/suspend|\/reactivate|\/invite)?$/.exec(path);
    const lifeOf = guestLife && members.find((known) => known._id === guestLife[1] && known.type === 'guest' && known.status !== 'removed');
    if (guestLife && lifeOf && (method === 'POST' || method === 'DELETE')) {
      const action = guestLife[2] ?? '';
      if (method === 'POST' && action === '/suspend') {
        if (lifeOf.status !== 'active') return fail(route, 422, 'VALIDATION_ERROR');
        Object.assign(lifeOf, { status: 'suspended', suspendedAt: new Date().toISOString() });
        return ok(route, lifeOf);
      }
      if (method === 'POST' && action === '/reactivate') {
        if (lifeOf.status !== 'suspended') return fail(route, 422, 'VALIDATION_ERROR');
        Object.assign(lifeOf, { status: 'active', suspendedAt: null });
        return ok(route, lifeOf);
      }
      if (method === 'DELETE' && (action === '' || (action === '/invite' && lifeOf.status === 'invited'))) {
        members.splice(members.indexOf(lifeOf), 1);
        guestIds.delete(lifeOf._id);
        return ok(route, null);
      }
    }
    // --- end guests ---

    const match = /^\/v1\/admin\/members\/([^/]+)(\/.*)?$/.exec(path);
    const member = match && members.find((known) => known._id === match[1] && known.status !== 'removed');
    if (!match || !member) return fail(route, 404, 'RESOURCE_NOT_FOUND');
    const rest = match[2] ?? '';
    const isYou = member.globalIdentityId === amara.globalId;
    const guarded = () => (isYou ? 'MEMBER_SELF_ACTION_FORBIDDEN' : member.role === 'OWNER' ? 'MEMBER_OWNER_PROTECTED' : !ownedHere(member) ? 'MEMBER_NOT_MANAGED' : null);

    if (method === 'DELETE' && rest === '') {
      if (isYou) return fail(route, 403, 'MEMBER_SELF_ACTION_FORBIDDEN');
      if (member.role === 'OWNER') return fail(route, 403, 'MEMBER_OWNER_PROTECTED');
      removedFrom.set(member._id, member.status);
      const removedAt = new Date();
      Object.assign(member, { status: 'removed', removedAt: removedAt.toISOString(), restorableUntil: new Date(removedAt.getTime() + 20 * 24 * 60 * 60 * 1000).toISOString() });
      return ok(route, null);
    }

    if (method === 'PATCH' && rest === '') {
      const change = body as UpdateMemberBody;
      if (member.role === 'OWNER' && !isYou) return fail(route, 403, 'MEMBER_OWNER_PROTECTED');
      if ((change.firstName !== undefined || change.lastName !== undefined) && !ownedHere(member)) return fail(route, 403, 'MEMBER_NOT_MANAGED');
      if (member.person && change.firstName !== undefined) member.person.firstName = change.firstName;
      if (member.person && change.lastName !== undefined) member.person.lastName = change.lastName;
      if (member.person && (change.firstName !== undefined || change.lastName !== undefined)) member.person.displayName = [member.person.firstName, member.person.lastName].filter(Boolean).join(' ');
      Object.assign(member.profile.contact, change.profile?.contact ?? {});
      Object.assign(member.profile.employee, change.profile?.employee ?? {});
      if (change.role) member.role = change.role;
      return ok(route, member);
    }
    if (method === 'PUT' && rest === '/primary-address') {
      const refused = guarded() ?? (member.type === 'guest' ? 'MEMBER_NOT_MANAGED' : null);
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
      const refused = guarded();
      if (refused) return fail(route, 403, refused);
      if (!member.twoStep.methods?.includes('totp')) return fail(route, 409, 'TWO_STEP_NOT_ENROLLED');
      securityOf(member).backupCodesRemaining = exampleBackupCodes.length;
      return ok(route, { codes: exampleBackupCodes });
    }
    if (method === 'POST' && rest === '/resend-invite') return ok(route, null);
    return fail(route, 404, 'NOT_FOUND');
  }

  // --- resources ---
  // Registered last, so asked first: the Buildings and resources routes answer from their own module.
  await mockResources(page, options, (call) => api.calls.push({ ...call, authorization: 'Bearer', client: 'web' }));
  // --- end resources ---
  // --- directory settings ---
  const policyWorld = () => ({
    units: unitList,
    members,
    groups: groupState,
    peopleIn: (groupId: string) => new Set(everyoneIn(groupId).flatMap(({ seat }) => (seat.subject.startsWith('user:') ? [seat.subject.slice(5)] : []))),
    unitOfPath: (path: string) => unitList.find((one) => one.path === path)?._id ?? null,
  });
  await mockDirectorySettings(page, options, policyWorld, () => groupState, (call) => api.calls.push({ ...call, authorization: 'Bearer', client: 'web' }));
  // --- end directory settings ---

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
