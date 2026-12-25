import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { FRESH_ON_FOCUS, refetchOnFocusAfter, refreshSecurity, securityKeys } from './queries';

const account = 'h-0';
const outOfDate = (queryClient: QueryClient, key: readonly unknown[]) => queryClient.getQueryState(key)?.isInvalidated ?? false;

const cached = () => {
  const queryClient = new QueryClient();
  for (const key of [securityKeys.summary(account), securityKeys.checkup(account), securityKeys.devices(account), securityKeys.passkeys(account), securityKeys.recovery(account), securityKeys.promptPhones(account), securityKeys.event(account, 'ev-1'), securityKeys.event(account, 'ev-2'), securityKeys.summary('h-1')]) {
    queryClient.setQueryData(key, { read: 1 });
  }
  return queryClient;
};

describe('refreshSecurity', () => {
  it('marks the summary, the checkup and the activity list, and only the parts a change touched', async () => {
    const queryClient = cached();
    await refreshSecurity(queryClient, account, ['passkeys']);
    expect(outOfDate(queryClient, securityKeys.summary(account))).toBe(true);
    expect(outOfDate(queryClient, securityKeys.checkup(account))).toBe(true);
    expect(outOfDate(queryClient, securityKeys.passkeys(account))).toBe(true);
    expect(outOfDate(queryClient, securityKeys.devices(account))).toBe(false);
    expect(outOfDate(queryClient, securityKeys.recovery(account))).toBe(false);
    expect(outOfDate(queryClient, securityKeys.summary('h-1'))).toBe(false);
  });

  it('counts every event page and the Yahel prompt’s phones as devices, since they say whether a device is signed in', async () => {
    const queryClient = cached();
    await refreshSecurity(queryClient, account, ['devices']);
    for (const key of [securityKeys.devices(account), securityKeys.event(account, 'ev-1'), securityKeys.event(account, 'ev-2'), securityKeys.promptPhones(account)]) expect(outOfDate(queryClient, key)).toBe(true);
    expect(outOfDate(queryClient, securityKeys.passkeys(account))).toBe(false);
  });

  it('never lets a read that began before the change write its old answer into the cache', async () => {
    const queryClient = new QueryClient();
    const key = securityKeys.summary(account);
    // The server's answer is decided when the request arrives; the change lands while the first is on its way.
    let answer = 'before';
    const pending: (() => void)[] = [];
    const queryFn = () => {
      const sentAnswer = answer;
      return new Promise<string>((resolve) => pending.push(() => resolve(sentAnswer)));
    };
    // A page reading the summary.
    const unsubscribe = new QueryObserver(queryClient, { queryKey: key, queryFn, staleTime: Infinity }).subscribe(() => undefined);
    await vi.waitFor(() => expect(pending).toHaveLength(1));

    answer = 'after';
    const refreshed = refreshSecurity(queryClient, account);
    await vi.waitFor(() => expect(pending).toHaveLength(2));
    for (const answerNow of pending) answerNow();
    await refreshed;

    await vi.waitFor(() => expect(queryClient.getQueryData(key)).toBe('after'));
    unsubscribe();
  });
});

describe('refetchOnFocusAfter', () => {
  const at = (dataUpdatedAt: number) => ({ state: { dataUpdatedAt } }) as Parameters<typeof refetchOnFocusAfter>[0];

  it('reads the summary and the activity list again on coming back once they are over 30 seconds old', () => {
    expect(refetchOnFocusAfter(at(0), FRESH_ON_FOCUS + 1)).toBe('always');
    expect(refetchOnFocusAfter(at(0), FRESH_ON_FOCUS)).toBe(false);
  });
});
