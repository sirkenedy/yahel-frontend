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
