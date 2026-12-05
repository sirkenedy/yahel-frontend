import { createAdminClient } from '@yahel/api-client/admin';
import type { AdminClient } from '@yahel/api-client/admin';
import type { Session } from '@yahel/auth';

/** Admin's session: the shared one, with the administrator's methods that only this app downloads. */
export type AdminSession = Session & { admin: AdminClient };

/** Adds the administrator's methods to a session, through its own client, so tokens and refresh are shared. */
export const withAdmin = (session: Session): AdminSession => Object.assign(session, { admin: createAdminClient(session.api) });
