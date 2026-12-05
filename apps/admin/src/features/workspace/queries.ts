import { queryOptions } from '@tanstack/react-query';
import type { AdminSession } from '../../shared/admin-session';

type Admin = Pick<AdminSession, 'admin'>;

// The backend takes the workspace from the access token; the key still names it, so one workspace's data never answers for another's after a switch.
export const workspaceQuery = ({ admin }: Admin, tenantId: string) => queryOptions({ queryKey: ['workspace', tenantId, 'details'], queryFn: () => admin.tenants.get() });

export const domainsQuery = ({ admin }: Admin, tenantId: string) => queryOptions({ queryKey: ['workspace', tenantId, 'domains'], queryFn: () => admin.tenants.domains.list() });

/** Everything Home shows (setup, people, the primary domain, billing, 2-step), counted by the server in one answer. */
export const dashboardQuery = ({ admin }: Admin, tenantId: string) => queryOptions({ queryKey: ['workspace', tenantId, 'dashboard'], queryFn: () => admin.tenants.dashboard() });
