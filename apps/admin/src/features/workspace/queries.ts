import { queryOptions } from '@tanstack/react-query';
import type { Session } from '@yahel/auth';

type Api = Pick<Session, 'api'>;

// The backend takes the workspace from the access token; the key still names it, so one workspace's data never answers for another's after a switch.
export const workspaceQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['workspace', tenantId, 'details'], queryFn: () => api.tenants.get() });

export const domainsQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['workspace', tenantId, 'domains'], queryFn: () => api.tenants.domains.list() });
