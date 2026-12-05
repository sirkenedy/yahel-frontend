import type { TargetAudience } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { appsOf, inListOrder } from './audience';
import { audiencesMessages as m } from './messages';

const audience = (over: Partial<TargetAudience>): TargetAudience => ({ _id: 'a', tenantId: 't', name: 'A', isDefault: false, memberCount: 0, usedIn: [], createdBy: 'g', createdAt: '', updatedAt: '', ...over });

describe('audiences', () => {
  it('lists the default audience first and keeps the rest in the server’s order', () => {
    const list = inListOrder([audience({ _id: 'b' }), audience({ _id: 'default', isDefault: true }), audience({ _id: 'c' })]);
    expect(list.map((one) => one._id)).toEqual(['default', 'b', 'c']);
  });

  it('names the apps an audience is used in, in the pages’ order', () => {
    expect(appsOf(audience({ usedIn: ['chat', 'drive'] }))).toEqual(['drive', 'chat']);
    expect(m.usedIn(appsOf(audience({ usedIn: ['chat', 'drive'] })))).toBe('Drive and Docs and Chat');
    expect(m.usedIn([])).toBe('Not used yet');
  });
});
