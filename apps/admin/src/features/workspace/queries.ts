import { queryOptions } from '@tanstack/react-query';
import type { Session } from '@yahel/auth';

type Api = Pick<Session, 'api'>;

// The backend takes the workspace from the access token; the key still names it, so one workspace's data never answers for another's after a switch.
export const workspaceQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['workspace', tenantId, 'details'], queryFn: () => api.tenants.get() });

export const domainsQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['workspace', tenantId, 'domains'], queryFn: () => api.tenants.domains.list() });

/** Everything Home shows (setup, people, the primary domain, billing, 2-step), counted by the server in one answer. */
export const dashboardQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['workspace', tenantId, 'dashboard'], queryFn: () => api.tenants.dashboard() });
