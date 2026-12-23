import { describe, expect, it } from 'vitest';
import { sameSectionFor, sectionOf, accountSections } from './sections';

describe('sections', () => {
  it('knows the section a page is in, including an item’s own page', () => {
    expect(sectionOf(accountSections('0'), '/u/0/linked-apps')).toBe('linked-apps');
    expect(sectionOf(accountSections('0'), '/u/0/linked-apps/kanban-cloud')).toBe('linked-apps');
    expect(sectionOf(accountSections('0'), '/u/0/')).toBeNull();
  });

  it('opens another account in the same section, at its start', () => {
    expect(sameSectionFor('0', '2', '/u/0/linked-apps')).toBe('/u/2/linked-apps');
    expect(sameSectionFor('0', '2', '/u/0/linked-apps/kanban-cloud')).toBe('/u/2/linked-apps');
  });
});

describe('Security and sign-in', () => {
  it('comes first in the menu, so the account opens there, and holds its own pages', () => {
    expect(accountSections('1').map((section) => section.id)).toEqual(['security', 'linked-apps']);
    expect(sectionOf(accountSections('1'), '/u/1/security/devices/client-1')).toBe('security');
    expect(sameSectionFor('1', '3', '/u/1/security/two-step')).toBe('/u/3/security');
  });

  it('counts the recommendations left beside Security and sign-in, and says nothing when there are none', () => {
    expect(accountSections('0', 5)[0]!.badge).toEqual({ text: '5', label: '5 recommendations' });
    expect(accountSections('0', 0)[0]!.badge).toBeUndefined();
  });
});
