import { describe, expect, it } from 'vitest';
import { ApiError } from '@yahel/api-client';
import { unitsMessages as m } from './messages';
import { personRefusalOf, refusalOf } from './refusals';
import { foldableOf, isNameTaken, kindOf, moveWhy, rowsOf, totalOf } from './unit-tree';
import { units } from './test-session';

const byName = (name: string) => units.find((unit) => unit.name === name)!;
const why = { guests: 'guests', here: 'here', itself: 'itself', inside: 'inside' };

describe('unit tree', () => {
  it('draws the organisation first, then Guests, then the rest by name, each followed by the units inside it', () => {
    expect(rowsOf(units, {}).map((row) => [row.unit.name, row.depth])).toEqual([
      ['Northwind Studio', 0],
      ['Guests', 1],
      ['Lagos office', 1],
      ['Design team', 2],
      ['Media unit', 3],
    ]);
  });

  it('leaves out the units inside a folded one', () => {
    expect(rowsOf(units, { closed: new Set([byName('Lagos office')._id]) }).map((row) => row.unit.name)).toEqual(['Northwind Studio', 'Guests', 'Lagos office']);
  });

  it('searches names, and descriptions when asked, as a flat list with each unit’s place', () => {
    const found = rowsOf(units, { q: 'brand', withDescription: true });
    expect(found.map((row) => [row.unit.name, row.depth, row.place])).toEqual([['Design team', 0, 'Northwind Studio › Lagos office']]);
    expect(rowsOf(units, { q: 'brand' })).toEqual([]);
    expect(rowsOf(units, { q: 'MEDIA' }).map((row) => [row.unit.name, row.place])).toEqual([['Media unit', 'Northwind Studio › Lagos office › Design team']]);
  });

  it('tells the organisation, Guests and the units the organisation made apart', () => {
    expect([kindOf(byName('Northwind Studio')), kindOf(byName('Guests')), kindOf(byName('Lagos office'))]).toEqual(['root', 'guest', 'unit']);
  });

  it('counts the people in a unit and those inside it, preferring the server’s count', () => {
    expect(totalOf(byName('Lagos office'), units)).toBe(4);
    expect(totalOf({ ...byName('Lagos office'), memberCountTotal: 9 }, units)).toBe(9);
  });

  it('folds only units below the organisation that have units inside them', () => {
    expect(foldableOf(units).map((unit) => unit.name)).toEqual(['Lagos office', 'Design team']);
  });

  it('finds a name already used at the same level, whatever its case, but not the unit itself', () => {
    expect(isNameTaken(units, ' design TEAM ', byName('Lagos office')._id)).toBe(true);
    expect(isNameTaken(units, 'Design team', byName('Northwind Studio')._id)).toBe(false);
    expect(isNameTaken(units, 'Design team', byName('Lagos office')._id, byName('Design team')._id)).toBe(false);
  });

  it('keeps a unit from moving into Guests, itself, a unit inside it, or where it already is', () => {
    const reason = moveWhy(byName('Design team'), units, why);
    expect(reason(byName('Guests'))).toBe('guests');
    expect(reason(byName('Design team'))).toBe('itself');
    expect(reason(byName('Media unit'))).toBe('inside');
    expect(reason(byName('Lagos office'))).toBe('here');
    expect(reason(byName('Northwind Studio'))).toBeNull();
  });
});

describe('refusals', () => {
  const refused = (code: string, status = 422) => new ApiError({ status, code, message: code });

  it('says plainly what the server refused and what to do', () => {
    expect(refusalOf(refused('OU_GUEST_NO_CHILDREN'), 'create')).toBe(m.refused.guestsNoSubUnits);
    expect(refusalOf(refused('MEMBER_GUEST_UNIT_LOCKED'), 'people')).toBe(m.refused.guestLocked);
    expect(refusalOf(refused('FORBIDDEN', 403), 'move')).toBe(m.refused.moveLocked);
    expect(refusalOf(refused('FORBIDDEN', 403), 'delete')).toBe(m.refused.deleteLocked);
    expect(refusalOf(refused('FORBIDDEN', 403), 'edit')).toBe(m.refused.editLocked);
    expect(refusalOf(refused('FORBIDDEN', 403), 'create')).toBe(m.refused.forbidden);
    expect(refusalOf(refused('FORBIDDEN', 403), 'people')).toBe(m.refused.forbidden);
    expect(refusalOf(refused('VALIDATION_ERROR'), 'people')).toBe(m.refused.gone);
    expect(refusalOf(refused('VALIDATION_ERROR'), 'move')).toBe(m.refused.insideItself);
    expect(refusalOf(refused('RESOURCE_NOT_FOUND', 404), 'edit')).toBe(m.refused.gone);
    expect(refusalOf(new ApiError({ status: 0, code: 'NETWORK', message: 'offline' }), 'create')).toBe(m.refused.offline);
    expect(refusalOf(new Error('boom'), 'create')).toBe(m.refused.server);
  });

  it('names why one person of a bulk move stayed', () => {
    expect(personRefusalOf('MEMBER_GUEST_UNIT_LOCKED')).toBe(m.refused.guestLocked);
    expect(personRefusalOf('MEMBER_SELF_ACTION_FORBIDDEN')).toBe(m.refused.self);
    expect(personRefusalOf('MEMBER_OWNER_PROTECTED')).toBe(m.refused.ownerProtected);
    expect(personRefusalOf('FORBIDDEN')).toBe(m.refused.notMovedOther);
  });
});
