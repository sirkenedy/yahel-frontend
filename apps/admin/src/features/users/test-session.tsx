import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '@yahel/api-client';
import type { MemberListQuery, MemberProfile, MemberSecurityOverview, Page, PersonGroup, Profile, WorkspaceGroup, WorkspaceMember, WorkspaceUnit } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { LinkRouter } from '@yahel/ui';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { createStore } from 'zustand';

export const me: Profile = { id: 'g-me', globalId: 'G1', email: 'amara@northwind.example', firstName: 'Amara', lastName: 'Okafor', displayName: 'Amara Okafor', photo: null, accountType: 'business' };

export const blankProfile: MemberProfile = {
  contact: { email: null, phone: null, address: { line1: null, line2: null, city: null, region: null, postalCode: null, country: null } },
  employee: { employeeId: null, jobTitle: null, type: null, manager: null, department: null, costCenter: null, location: { buildingId: null, floorName: null, floorSection: null } },
};

export const member = (over: Partial<WorkspaceMember>): WorkspaceMember => ({
  _id: 'm-1',
  globalIdentityId: 'g-1',
  tenantId: 't-1',
  role: 'MEMBER',
  type: 'internal',
  status: 'active',
  ou: null,
  person: null,
  profile: blankProfile,
  twoStep: { enrolled: false, methods: [], required: false },
  lastSignInAt: null,
  inviteSentTo: null,
  createdAt: '2026-11-03T10:00:00Z',
  ...over,
});

/** A person's Security tab as the server answers it: nothing set up unless `over` says so. */
export const securityOf = (over: Partial<MemberSecurityOverview> = {}): MemberSecurityOverview => ({
  password: { lastChangedAt: null, mustChangeAtNextSignIn: false },
  twoStep: { enrolled: false, methods: [], required: false, backupCodesRemaining: 0 },
  recovery: { email: null, phone: null, phoneVerified: false },
  counts: { passkeys: 0, devices: 0 },
  ...over,
});

/** A page as the server answers one, with all of it counted. */
export const pageOf = <T,>(items: T[]): Page<T> => ({ items, meta: { page: 1, limit: 100, total: items.length, totalPages: 1, nextPage: null, previousPage: null } });

export const owner = member({ _id: 'm-me', globalIdentityId: 'g-me', role: 'OWNER', lastSignInAt: '2026-11-20T09:41:00Z' });
export const invited = member({ _id: 'm-2', globalIdentityId: 'g-2', status: 'invited', inviteExpiresAt: '2026-12-01T00:00:00Z' });
export const admin = member({ _id: 'm-3', globalIdentityId: 'g-3', role: 'ADMIN' });
export const suspended = member({ _id: 'm-4', globalIdentityId: 'g-4', status: 'suspended', suspendedAt: '2026-11-10T00:00:00Z' });

const unit = (over: Partial<WorkspaceUnit> & Pick<WorkspaceUnit, '_id' | 'name' | 'path'>): WorkspaceUnit => ({ tenantId: 't-1', parentId: null, isGuest: false, memberCount: 0, ...over });
export const units: WorkspaceUnit[] = [
  unit({ _id: 'ou-root', name: 'Northwind Studio', path: '/' }),
  unit({ _id: 'ou-guests', name: 'Guests', path: '/guests', parentId: 'ou-root', isGuest: true }),
  unit({ _id: 'ou-lagos', name: 'Lagos office', path: '/lagos', parentId: 'ou-root' }),
  unit({ _id: 'ou-design', name: 'Design team', path: '/lagos/design', parentId: 'ou-lagos' }),
];

const nameKey = (one: WorkspaceMember) => (one.person?.displayName ?? [one.person?.firstName, one.person?.lastName].filter(Boolean).join(' ')) || one.person?.email || '';

/** The people a list query leaves, filtered, sorted and paged the way the server does it; units count the ones inside them. */
export const answerList = (people: WorkspaceMember[], query: MemberListQuery = {}): Page<WorkspaceMember> => {
  const paths = units.filter((one) => query.ouIds?.includes(one._id)).map((one) => one.path);
  const pathOf = (one: WorkspaceMember) => one.ou?.path ?? one.ouPath ?? '/';
  const search = query.search?.toLowerCase();
  const found = people
    .filter((one) => (query.status ? one.status === query.status : one.status !== 'removed'))
    .filter((one) => !query.type || one.type === query.type)
    .filter((one) => query.isTwoStepEnrolled === undefined || one.twoStep.enrolled === query.isTwoStepEnrolled)
    .filter((one) => !search || nameKey(one).toLowerCase().startsWith(search) || (one.person?.email ?? '').toLowerCase().startsWith(search))
    .filter((one) => !query.ouIds?.length || paths.some((path) => pathOf(one) === path || (query.includeSubUnits !== false && (path === '/' || pathOf(one).startsWith(`${path}/`)))));
  if (query.sort === 'name') found.sort((a, b) => nameKey(a).localeCompare(nameKey(b)) * (query.order === 'DESC' ? -1 : 1));
  const limit = query.limit ?? 100;
  const page = query.page ?? 1;
  const totalPages = Math.max(1, Math.ceil(found.length / limit));
  return { items: found.slice((page - 1) * limit, page * limit), meta: { page, limit, total: found.length, totalPages, nextPage: page < totalPages ? page + 1 : null, previousPage: page > 1 ? page - 1 : null } };
};

/** A session whose API answers from `members`, as an owner signed in as `me`; and a wrapper with a query client and links that go nowhere. */
export function testSession(members: WorkspaceMember[], overrides: Record<string, unknown> = {}) {
  let listed = members;
  const api = {
    tenants: {
      members: {
        list: vi.fn(async (query?: MemberListQuery) => answerList(listed, query)),
        get: vi.fn(async (id: string) => {
          const found = listed.find((one) => one._id === id);
          if (!found) throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'gone' });
          return { security: { requirePasswordChange: false, passwordChangedAt: null }, ...found };
        }),
        listRemoved: vi.fn(async () => pageOf([])),
        changeUnit: vi.fn(async (id: string) => listed.find((one) => one._id === id)),
        bulkMove: vi.fn(async (ids: readonly string[]) => ({ succeeded: [...ids], failed: [] })),
        bulkSuspend: vi.fn(async (ids: readonly string[]) => ({ succeeded: [...ids], failed: [] })),
        bulkRemove: vi.fn(async (ids: readonly string[]) => ({ succeeded: [...ids], failed: [] })),
        security: vi.fn(async () => securityOf()),
        passkeys: vi.fn(async () => pageOf([])),
        devices: vi.fn(async () => pageOf([])),
        groups: vi.fn(async (): Promise<Page<PersonGroup>> => pageOf<PersonGroup>([])),
        setGroups: vi.fn(async (): Promise<{ items: PersonGroup[] }> => ({ items: [] })),
        ...overrides,
      },
      units: { list: vi.fn(async () => units) },
      groups: { list: vi.fn(async (): Promise<Page<WorkspaceGroup>> => pageOf<WorkspaceGroup>([])) },
      domains: { list: vi.fn(async () => [{ _id: 'd-1', domain: 'northwind.example', status: 'verified', isPrimary: true }]) },
    },
  };
  const session = { admin: api, store: createStore(() => ({ status: 'signed-in', profile: me, slot: 0, handle: 'h' })) } as unknown as AdminSession;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const navigate = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <LinkRouter navigate={navigate}>{children}</LinkRouter>
    </QueryClientProvider>
  );
  return { api, session, wrapper, navigate, client, setMembers: (next: WorkspaceMember[]) => (listed = next) };
}
