import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MemberListQuery, Page, WorkspaceMember, WorkspaceUnit } from '@yahel/api-client';
import { LinkRouter } from '@yahel/ui';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import type { AdminSession } from '../../shared/admin-session';

const unit = (over: Partial<WorkspaceUnit> & Pick<WorkspaceUnit, '_id' | 'name' | 'path'>): WorkspaceUnit => ({ tenantId: 't-1', parentId: null, isGuest: false, memberCount: 0, description: null, ...over });

/** The prototype's units, with Media unit inside Design team so moves have a unit inside the one moving. */
export const units: WorkspaceUnit[] = [
  unit({ _id: 'ou-root', name: 'Northwind Studio', path: '/', memberCount: 1, description: 'Everyone in your organisation' }),
  unit({ _id: 'ou-guests', name: 'Guests', path: '/guests', parentId: 'ou-root', isGuest: true, memberCount: 1, description: 'People from outside you invite. Yahel manages this unit.' }),
  unit({ _id: 'ou-lagos', name: 'Lagos office', path: '/lagos', parentId: 'ou-root', memberCount: 2, description: 'Staff based in the Lagos office' }),
  unit({ _id: 'ou-design', name: 'Design team', path: '/lagos/design', parentId: 'ou-lagos', memberCount: 2, description: 'Product and brand designers' }),
  unit({ _id: 'ou-media', name: 'Media unit', path: '/lagos/design/media', parentId: 'ou-design' }),
];

export const person = (id: string, name: string, ouId: string, over: Partial<WorkspaceMember> = {}): WorkspaceMember => {
  const [firstName = null, lastName = null] = name.split(' ');
  const ou = units.find((one) => one._id === ouId)!;
  return {
    _id: id,
    globalIdentityId: `g-${id}`,
    tenantId: 't-1',
    role: 'MEMBER',
    type: 'internal',
    status: 'active',
    ou: { _id: ou._id, name: ou.name, path: ou.path },
    person: { displayName: name, firstName, lastName, email: `${firstName?.toLowerCase()}@northwind.example`, photoUrl: null, accountType: 'managed' },
    profile: { contact: { email: null, phone: null, address: { line1: null, line2: null, city: null, region: null, postalCode: null, country: null } }, employee: { employeeId: null, jobTitle: null, type: null, manager: null, department: null, costCenter: null, location: { buildingId: null, floorName: null, floorSection: null } } },
    twoStep: { enrolled: false, methods: [], required: false },
    lastSignInAt: null,
    inviteSentTo: null,
    ...over,
  };
};

export const people = [person('m-tunde', 'Tunde Bakare', 'ou-lagos', { status: 'invited' }), person('m-kofi', 'Kofi Mensah', 'ou-lagos'), person('m-priya', 'Priya Nair', 'ou-design')];

const pageOf = <T,>(items: T[]): Page<T> => ({ items, meta: { page: 1, limit: 100, total: items.length, totalPages: 1, nextPage: null, previousPage: null } });

/** A session whose units and people answer from memory as the server does; and a wrapper with a query client and links that go nowhere. */
export function testSession(overrides: { units?: Record<string, unknown>; members?: Record<string, unknown> } = {}) {
  let listed = [...people];
  const api = {
    tenants: {
      units: {
        list: vi.fn(async () => units),
        create: vi.fn(async (body: { name: string; parentId?: string }) => unit({ _id: 'ou-new', name: body.name, path: `/${body.name}`, parentId: body.parentId ?? 'ou-root' })),
        update: vi.fn(async (id: string, body: { name?: string }) => ({ ...units.find((one) => one._id === id)!, ...body })),
        move: vi.fn(async (id: string, parentId: string) => ({ ...units.find((one) => one._id === id)!, parentId })),
        remove: vi.fn(async () => null),
        ...overrides.units,
      },
      members: {
        list: vi.fn(async (query: MemberListQuery = {}) => pageOf(listed.filter((one) => !query.ouIds?.length || query.ouIds.includes(one.ou?._id ?? '')))),
        bulkMove: vi.fn(async (ids: readonly string[]) => {
          listed = listed.filter((one) => !ids.includes(one._id));
          return { succeeded: [...ids], failed: [] };
        }),
        ...overrides.members,
      },
    },
  };
  const session = { admin: api } as unknown as AdminSession;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <LinkRouter navigate={vi.fn()}>{children}</LinkRouter>
    </QueryClientProvider>
  );
  return { api, session, wrapper, client };
}
