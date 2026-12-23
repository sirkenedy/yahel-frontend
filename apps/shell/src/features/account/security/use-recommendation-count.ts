import { useQuery } from '@tanstack/react-query';
import { createSecurityClient } from '@yahel/api-client/security';
import type { Session } from '@yahel/auth';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { accountKeyOf } from '../linked-apps/linked-apps';
import { summaryQuery } from './queries';

/** How many security recommendations the account in `slot` has left, from the Security page's one read; 0 until it is known. */
export function useRecommendationCount(session: Session, slot: string) {
  const handle = useStore(session.store, (state) => state.handle);
  const security = useMemo(() => createSecurityClient(session.api), [session.api]);
  const summary = useQuery({ ...summaryQuery(security, accountKeyOf(slot, handle)), select: (data) => data.recommendations.length });
  return summary.data ?? 0;
}
