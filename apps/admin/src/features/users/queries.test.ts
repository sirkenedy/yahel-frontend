import type { PersonGroup } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { everyoneMatching, groupsQuery, personGroupsQuery } from './queries';
import { member, testSession } from './test-session';

describe('everyoneMatching', () => {
  it('reads every page of a filter, a hundred at a time', async () => {
    const people = Array.from({ length: 230 }, (_, index) => member({ _id: `m-${index}`, status: index % 2 ? 'active' : 'invited' }));
    const { session, api } = testSession(people);
    const found = await everyoneMatching(session, { status: 'active' });
    expect(found).toHaveLength(115);
    expect(api.tenants.members.list).toHaveBeenCalledTimes(2);
    expect(api.tenants.members.list).toHaveBeenLastCalledWith({ status: 'active', page: 2, limit: 100 });
  });
});

describe('groupsQuery', () => {
  it('asks the server for a page of groups matching the search', async () => {
    const { session, api } = testSession([]);
    const { queryFn } = groupsQuery(session, 't-1', 'eng');
    await (queryFn as (context: { pageParam: number }) => Promise<unknown>)({ pageParam: 2 });
    expect(api.tenants.groups.list).toHaveBeenCalledWith({ search: 'eng', page: 2, limit: 50 });
  });
});

describe('personGroupsQuery', () => {
  it('reads every page of a person’s groups, direct and through nested groups, since the panel saves the whole set', async () => {
    const { session, api } = testSession([]);
    const one = (id: string): PersonGroup => ({ group: { _id: id, name: id, email: `${id}@northwind.example` }, how: 'direct', role: 'member' });
    const meta = (page: number, nextPage: number | null) => ({ page, limit: 100, total: 101, totalPages: 2, nextPage, previousPage: null });
    api.tenants.members.groups.mockResolvedValueOnce({ items: [one('g-1')], meta: meta(1, 2) }).mockResolvedValueOnce({ items: [one('g-2')], meta: meta(2, null) });
    const { queryFn } = personGroupsQuery(session, 't-1', 'm-1');
    await expect((queryFn as () => Promise<unknown>)()).resolves.toEqual([one('g-1'), one('g-2')]);
    expect(api.tenants.members.groups).toHaveBeenLastCalledWith('m-1', { scope: 'all', page: 2, limit: 100 });
  });
});
