import { useQuery } from '@tanstack/react-query';
import { createSecurityClient } from '@yahel/api-client/security';
import type { Session } from '@yahel/auth';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { accountKeyOf } from '../linked-apps/linked-apps';
import { summaryQuery } from './queries';

/**
 * The Security page's one read for the frame around every page of the account in `slot`: the menu counts its
 * recommendations and the header's search says how each setting stands. `undefined` until it is known.
 */
export function useAccountSummary(session: Session, slot: string) {
  const handle = useStore(session.store, (state) => state.handle);
  const security = useMemo(() => createSecurityClient(session.api), [session.api]);
  return useQuery(summaryQuery(security, accountKeyOf(slot, handle))).data;
}
