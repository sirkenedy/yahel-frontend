import { describe, expect, it } from 'vitest';
import { everyoneMatching, groupsQuery } from './queries';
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
  it('asks for a hundred groups and answers with the groups alone', async () => {
    const { session, api } = testSession([]);
    const group = { _id: 'g-1', name: 'Engineering', email: 'engineering@northwind.example' };
    api.tenants.groups.list.mockResolvedValueOnce({ items: [group], meta: { page: 1, limit: 100, total: 1, totalPages: 1, nextPage: null, previousPage: null } } as never);
    const { queryFn } = groupsQuery(session, 't-1');
    await expect((queryFn as () => Promise<unknown>)()).resolves.toEqual([group]);
    expect(api.tenants.groups.list).toHaveBeenCalledWith({ limit: 100 });
  });
});
