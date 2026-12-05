import { describe, expect, it } from 'vitest';
import { member, units } from '../features/users/test-session';
import { trailOf, unitFilterOf, unitOf, unitsOrRoot } from './units';

describe('units', () => {
  it('asks for the units picked, the organisation’s own among them, but never the stand-in for a workspace with no units', () => {
    expect(unitFilterOf(['ou-root', 'ou-lagos'])).toEqual(['ou-root', 'ou-lagos']);
    expect(unitFilterOf([unitsOrRoot([], 't-1', 'Northwind Studio')[0]!._id])).toEqual([]);
  });

  it('finds a person’s unit from the one the server names, then the organisation', () => {
    expect(unitOf(member({ ou: { _id: 'ou-design', name: 'Design team', path: '/lagos/design' } }), units)?.name).toBe('Design team');
    expect(unitOf(member({ ou: null }), units)?.name).toBe('Northwind Studio');
  });
});

describe('trailOf', () => {
  it('names a unit by its place in the tree, from the organisation down', () => {
    expect(trailOf(units.find((one) => one._id === 'ou-design')!, units)).toBe('Northwind Studio › Lagos office › Design team');
    expect(trailOf(units[0]!, units)).toBe('Northwind Studio');
  });
});
