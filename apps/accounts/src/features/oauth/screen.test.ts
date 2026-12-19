import type { OAuthDecision, OAuthRequest } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { consentScreenFor, exampleOf, languageName, scopeIcon, scopesHeld, scopesToAsk, scopesToSend, screenFor } from './screen';

const basic = [
  { scope: 'openid', level: 'basic', description: 'Know who you are on Yahel' },
  { scope: 'email', level: 'basic', description: 'See your email address' },
  { scope: 'profile', level: 'basic', description: 'See your name, profile photo and language' },
] as const;
const calendarRead = { scope: 'calendar.read', level: 'sensitive', description: 'See your calendars and events' } as const;
const calendarWrite = { scope: 'calendar.write', level: 'sensitive', description: 'Create, change and delete events in your calendars' } as const;
const mailRead = { scope: 'mail.read', level: 'sensitive', description: 'Read all your email' } as const;

const requestFor = (scopes: OAuthRequest['scopes'], app: Partial<OAuthRequest['app']> = {}): OAuthRequest => ({
  app: { name: 'Kanban Cloud', verified: true, firstParty: false, since: '2026-03-02T09:00:00.000Z', ...app },
  scopes,
});
const decided = (decision: Partial<OAuthDecision>): OAuthDecision => ({ blocked: false, alreadyGranted: [], toGrant: [], needsConsent: true, unverifiedWarning: false, ...decision });

describe('screenFor', () => {
  it('lets one of our own apps in at once, whatever the decision says', () => {
    expect(screenFor(requestFor([...basic], { firstParty: true }), decided({ needsConsent: true, toGrant: ['openid'] }))).toBe('approve');
  });

  it('lets an app in at once when it already has everything it asks for', () => {
    expect(screenFor(requestFor([...basic]), decided({ needsConsent: false, alreadyGranted: ['openid', 'email', 'profile'] }))).toBe('approve');
  });

  it('stops a work account its organisation has not let use the app, before anything else', () => {
    expect(screenFor(requestFor([...basic, mailRead], { verified: false }), decided({ blocked: true, unverifiedWarning: true, toGrant: ['mail.read'] }))).toBe('blocked');
  });

  it('warns about an app Yahel has not checked, then asks', () => {
    const decision = decided({ unverifiedWarning: true, toGrant: ['openid', 'mail.read'] });
    expect(screenFor(requestFor([...basic, mailRead], { verified: false }), decision)).toBe('unverified');
    expect(consentScreenFor(decision)).toBe('consent');
  });

  it('asks only to sign in when everything still to grant is basic', () => {
    expect(screenFor(requestFor([...basic]), decided({ toGrant: ['openid', 'email', 'profile'] }))).toBe('sign-in');
  });

  it('asks for consent for sensitive scopes, and for more access when something was given before', () => {
    const request = requestFor([...basic, calendarRead, calendarWrite]);
    expect(screenFor(request, decided({ toGrant: ['openid', 'email', 'profile', 'calendar.read', 'calendar.write'] }))).toBe('consent');
    const more = decided({ alreadyGranted: ['openid', 'email', 'profile', 'calendar.read'], toGrant: ['calendar.write'] });
    expect(screenFor(request, more)).toBe('more-access');
    expect(scopesToAsk(request, more).map((scope) => scope.scope)).toEqual(['calendar.write']);
    expect(scopesHeld(request, more).map((scope) => scope.scope)).toEqual(['calendar.read']);
  });
});

describe('scopesToSend', () => {
  it('sends only the boxes ticked, out of those offered', () => {
    expect(scopesToSend([calendarRead, calendarWrite], ['calendar.write', 'mail.read'])).toEqual(['calendar.write']);
    expect(scopesToSend([calendarRead, calendarWrite], [])).toEqual([]);
  });

  it('sends a single scope, which is offered without a box', () => {
    expect(scopesToSend([mailRead], [])).toEqual(['mail.read']);
  });

  it('sends nothing for basic sign-in: the server keeps it', () => {
    expect(scopesToSend([], [])).toEqual([]);
  });
});

describe('words for a scope', () => {
  it('draws a scope by the product its name starts with', () => {
    expect(scopeIcon('calendar.read')).toBe('calendar');
    expect(scopeIcon('calendar.write')).toBe('calendar-edit');
    expect(scopeIcon('drive.file')).toBe('drive');
    expect(scopeIcon('mail.read')).toBe('mail');
    expect(scopeIcon('something.else')).toBe('lock');
  });

  it('names the first product it knows, or nothing', () => {
    expect(exampleOf([mailRead, calendarRead])).toBe('your mail');
    expect(exampleOf([{ scope: 'tasks.read', level: 'sensitive', description: 'See your tasks' }])).toBeNull();
  });

  it('names the account’s language in its own words, and nothing without one', () => {
    expect(languageName('en-NG')).toBe('English (Nigeria)');
    expect(languageName(null)).toBeNull();
    expect(languageName('not a locale!')).toBeNull();
  });
});
