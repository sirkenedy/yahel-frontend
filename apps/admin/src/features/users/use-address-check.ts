import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { MemberAddressCheck } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { useEffect, useMemo, useState } from 'react';
import { addressCheckQuery } from './queries';

/** How long typing must pause before the addresses are checked. */
export const CHECK_DELAY = 400;

/**
 * Checks the rows' addresses as they are typed: once typing pauses, every address in one request. The last answer
 * stays until the next arrives, so a row's problem doesn't flicker while the person types elsewhere.
 */
export function useAddressCheck(session: AdminSession, tenantId: string, addresses: readonly string[]) {
  const key = addresses.join('\n');
  const [settled, setSettled] = useState(key);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(key), CHECK_DELAY);
    return () => clearTimeout(timer);
  }, [key]);
  const asked = useMemo(() => (settled ? settled.split('\n') : []), [settled]);
  const check = useQuery({ ...addressCheckQuery(session, tenantId, asked), placeholderData: keepPreviousData });
  return useMemo(() => new Map<string, MemberAddressCheck>((check.data?.items ?? []).map((item) => [item.address, item])), [check.data]);
}
