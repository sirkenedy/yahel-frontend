import { describe, expect, it } from 'vitest';
import { everyoneMatching } from './queries';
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
