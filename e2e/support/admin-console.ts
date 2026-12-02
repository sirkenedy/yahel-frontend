import type { Page, Route } from '@playwright/test';
import type { AdminDashboard, BillingSummary, MemberListQuery, WorkspaceDomain, WorkspaceMember, WorkspaceMemberDetails, WorkspaceUnit } from '../../packages/api-client/src/types';
import { amara, dashboardOf, deletedPeople, domains, groups, northwind, people, units, workspaceOf } from './admin-console-fixtures';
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
}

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
const fail = (route: Route, status: number, code: string) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code, message: `Server said: ${code}` }, meta: { requestId } }) });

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

  const members = options.members ?? [...Object.values(people), ...Object.values(deletedPeople)];
  const domainList = options.domains ?? domains;
  const unitList = (options.units ?? Object.values(units)).map((unit) => ({ ...unit, memberCount: members.filter((member) => member.status !== 'removed' && (member.ouPath ?? '/') === unit.path).length }));

  // Registered after the accounts mock, so these are asked first; anything else falls through to it.
  await page.route('**/api/v1/admin/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, '');
    const bulk = request.method() === 'POST' && /^\/v1\/admin\/members\/bulk-(move|suspend|reactivate|remove)$/.test(path);
    if (request.method() !== 'GET' && !bulk) return route.fallback();
    // What the backend's guards answer without a session; the accounts mock checks the token itself on its own paths.
    if (request.headers()['x-yahel-client'] !== 'web') return route.fallback();
    const authorization = request.headers()['authorization'];
    const body = bulk ? (request.postDataJSON() as { memberIds: string[]; ouId?: string }) : null;
    api.calls.push({ method: request.method(), path, body, authorization, client: 'web' });
    if (!authorization?.startsWith('Bearer ')) return fail(route, 401, 'SESSION_EXPIRED');

    if (body) {
      const failed = (options.bulkRefusals ?? []).filter((one) => body.memberIds.includes(one.memberId));
      return ok(route, { succeeded: body.memberIds.filter((id) => !failed.some((one) => one.memberId === id)), failed });
    }

    if (options.subscriptionRequired?.includes(path)) return fail(route, 402, 'SUBSCRIPTION_REQUIRED');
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
    if (path === '/v1/admin/members') {
      if (Number(url.searchParams.get('limit') ?? DEFAULT_LIMIT) > MAX_LIMIT) return fail(route, 422, 'VALIDATION_ERROR');
      const { items, meta } = listMembers(members, unitList, url.searchParams);
      return ok(route, items, meta);
    }
    const one = /^\/v1\/admin\/members\/([^/]+)$/.exec(path);
    if (one) {
      const member = members.find((known) => known._id === one[1] && known.status !== 'removed');
      return member ? ok(route, member) : fail(route, 404, 'RESOURCE_NOT_FOUND');
    }
    return route.fallback();
  });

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
