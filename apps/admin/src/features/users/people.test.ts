import { describe, expect, it } from 'vitest';
import { actionMessages } from './messages';
import { isGuest, mailtoOf, movingOf, personOf, whenOf } from './people';
import { invited, me, member, owner, suspended } from './test-session';

describe('people', () => {
  const people = [owner, invited, suspended].map((one) => personOf(one, me));

  it('knows the signed-in administrator by their identity, and everyone else by the person their membership carries', () => {
    expect(people[0]).toMatchObject({ isYou: true, name: 'Amara Okafor', email: 'amara@northwind.example', initials: 'AO' });
    expect(people[1]).toMatchObject({ isYou: false, name: null, email: null, initials: null });
    const kofi = member({ person: { displayName: null, firstName: 'Kofi', lastName: 'Asante', email: 'kofi.asante@northwind.example', photoUrl: null, accountType: 'managed' } });
    expect(personOf(kofi, me)).toMatchObject({ isYou: false, name: 'Kofi Asante', email: 'kofi.asante@northwind.example', initials: 'KA' });
    const pictured = member({ person: { displayName: 'Kofi Asante', firstName: 'Kofi', lastName: 'Asante', email: 'k@northwind.example', photoUrl: 'https://img.example/k.png', accountType: 'managed' } });
    expect(personOf(pictured, me).photo).toBe('https://img.example/k.png');
  });

  it('calls someone by their first name in a sentence, and by nothing when all it knows is their address', () => {
    const named = (person: Partial<NonNullable<Parameters<typeof member>[0]>['person']>) => personOf(member({ person: { displayName: null, firstName: null, lastName: null, email: 'x@northwind.example', photoUrl: null, accountType: 'managed', ...person } }), me).firstName;
    expect(named({ firstName: 'Kofi', lastName: 'Mensah' })).toBe('Kofi');
    expect(named({ displayName: 'Kofi Mensah' })).toBe('Kofi');
    expect(named({ displayName: 'emeritussoftdev@mail.example', accountType: 'guest' })).toBeNull();
    expect(named({})).toBeNull();
  });

  it('says when someone was added in the delete dialog, lowering only Today and Yesterday', () => {
    expect(actionMessages.remove.added('Today, 9:41')).toBe('Added today, 9:41');
    expect(actionMessages.remove.added('Yesterday')).toBe('Added yesterday');
    expect(actionMessages.remove.added('Nov 4, 2026')).toBe('Added Nov 4, 2026');
  });

  it('says today’s sign-ins as a time and older ones as a date', () => {
    const now = new Date('2026-11-20T15:00:00');
    expect(whenOf('2026-11-20T09:41:00', now)).toMatch(/^Today, /);
    expect(whenOf('2026-11-20T09:41:00', now)).toBe('Today, 9:41');
    expect(whenOf('2026-11-19T22:00:00', now)).toBe('Yesterday');
    expect(whenOf('2026-11-17T10:00:00', now)).toBe('3 days ago');
    expect(whenOf('2026-11-03T10:00:00', now)).toMatch(/2026/);
    expect(whenOf(null, now)).toBeNull();
  });

  it('names someone for the move confirmation, and knows a guest', () => {
    const kofi = personOf(member({ _id: 'm-k', person: { displayName: 'Kofi Asante', firstName: 'Kofi', lastName: 'Asante', email: 'k@northwind.example', photoUrl: null, accountType: 'managed' } }), me);
    expect(movingOf(kofi)).toEqual({ id: 'm-k', name: 'Kofi Asante', firstName: 'Kofi' });
    expect(isGuest(kofi)).toBe(false);
    expect(isGuest(personOf(member({ type: 'guest', role: 'GUEST' }), me))).toBe(true);
  });

  it('makes a mailto link with each address encoded, and several in Bcc', () => {
    expect(mailtoOf(['ada@client.example'])).toBe('mailto:ada%40client.example');
    expect(mailtoOf(['x?bcc=spy%40evil.example&y@client.example'])).toBe('mailto:x%3Fbcc%3Dspy%2540evil.example%26y%40client.example');
    expect(mailtoOf(['a@b.example', null, 'c@d.example'])).toBe('mailto:?bcc=a%40b.example,c%40d.example');
    expect(mailtoOf([null, undefined])).toBeNull();
  });
});
