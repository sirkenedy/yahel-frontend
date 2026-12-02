import { describe, expect, it } from 'vitest';
import { member, units } from './test-session';
import { ORGANISATION_UNIT, unitFilterOf, unitOf, unitsOrRoot } from './units';

describe('units', () => {
  it('asks for no units when the organisation itself is picked, since it holds everyone', () => {
    expect(unitFilterOf(units, ['ou-root', 'ou-lagos'])).toEqual([]);
    expect(unitFilterOf(units, ['ou-lagos', 'ou-guests'])).toEqual(['ou-lagos', 'ou-guests']);
    expect(unitFilterOf(unitsOrRoot([], 't-1', 'Northwind Studio'), [ORGANISATION_UNIT])).toEqual([]);
  });

  it('finds a person’s unit from the one the server names, then the organisation', () => {
    expect(unitOf(member({ ou: { _id: 'ou-design', name: 'Design team', path: '/lagos/design' } }), units)?.name).toBe('Design team');
    expect(unitOf(member({ ou: null }), units)?.name).toBe('Northwind Studio');
  });
});
