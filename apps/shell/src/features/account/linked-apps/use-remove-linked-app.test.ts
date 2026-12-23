import { QueryClient } from '@tanstack/react-query';
import type { LinkedApp, LinkedAppDetail } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { settleRemoval } from './use-remove-linked-app';

const kanban: LinkedApp = { clientId: 'kanban-cloud', name: 'Kanban Cloud', verified: true, signIn: { scopes: ['openid'], since: '2026-12-03T09:00:00.000Z' }, dataAccess: [{ product: 'calendar', scopes: ['calendar.read'] }], lastUsedAt: null, needsReview: false, reviewedAt: null };
const rides: LinkedApp = { ...kanban, clientId: 'lagos-rides', name: 'Lagos Rides', dataAccess: [] };
const list = ['linked-apps', 'h-0', 'list'];
const detail = (clientId: string) => ['linked-apps', 'h-0', 'app', clientId];
const cached = () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(list, [kanban, rides]);
  queryClient.setQueryData<LinkedAppDetail>(detail('kanban-cloud'), { ...kanban, about: {} });
  queryClient.setQueryData<LinkedAppDetail>(detail('lagos-rides'), { ...rides, about: {} });
  queryClient.setQueryData(['linked-apps', 'h-1', 'list'], [kanban]);
  return queryClient;
};

describe('settleRemoval', () => {
  it('keeps what is left of an app in the list and on its page', async () => {
    const queryClient = cached();
    expect(await settleRemoval(queryClient, 'h-0', kanban, 'signIn')).toBe(true);
    expect(queryClient.getQueryData<LinkedApp[]>(list)?.find((app) => app.clientId === 'kanban-cloud')).toMatchObject({ signIn: null, dataAccess: kanban.dataAccess });
    expect(queryClient.getQueryData<LinkedAppDetail>(detail('kanban-cloud'))).toMatchObject({ signIn: null, about: {} });
  });

  it('drops an app with nothing left from the list and forgets its page, so it is never shown as linked again', async () => {
    const queryClient = cached();
    expect(await settleRemoval(queryClient, 'h-0', rides, 'signIn')).toBe(false);
    expect(queryClient.getQueryData<LinkedApp[]>(list)?.map((app) => app.clientId)).toEqual(['kanban-cloud']);
    expect(queryClient.getQueryData(detail('lagos-rides'))).toBeUndefined();
    expect(await settleRemoval(queryClient, 'h-0', kanban, 'all')).toBe(false);
    expect(queryClient.getQueryData<LinkedApp[]>(list)).toEqual([]);
  });

  it('touches only the account it was made for', async () => {
    const queryClient = cached();
    await settleRemoval(queryClient, 'h-0', kanban, 'all');
    expect(queryClient.getQueryData<LinkedApp[]>(['linked-apps', 'h-1', 'list'])).toEqual([kanban]);
  });

  it('cancels a read under way, so it cannot write the old answer back', async () => {
    const queryClient = cached();
    let resolveRead: (apps: LinkedApp[]) => void = () => undefined;
    void queryClient.fetchQuery({ queryKey: list, queryFn: () => new Promise<LinkedApp[]>((resolve) => (resolveRead = resolve)), staleTime: 0 }).catch(() => undefined);
    await settleRemoval(queryClient, 'h-0', rides, 'all');
    resolveRead([kanban, rides]);
    await Promise.resolve();
    expect(queryClient.getQueryData<LinkedApp[]>(list)?.map((app) => app.clientId)).toEqual(['kanban-cloud']);
  });
});
