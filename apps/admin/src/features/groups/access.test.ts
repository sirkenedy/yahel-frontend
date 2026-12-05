import { describe, expect, it } from 'vitest';
import { isLocked, presetOf, toggleCell, typeOf, widest, withoutOutside } from './access';
import { plainWords } from './access-editor';

describe('group access', () => {
  it('works the type out from the whole bundle, as the server does', () => {
    expect(typeOf(presetOf('public'))).toBe('public');
    expect(typeOf(presetOf('restricted'))).toBe('restricted');
    // Team and Restricted share a grid; who can join tells them apart.
    expect(typeOf({ ...presetOf('restricted'), joinPolicy: 'anyone_can_join' })).toBe('team');
    expect(typeOf({ ...presetOf('team'), allowExternalMembers: true })).toBe('custom');
  });

  it('ticks the narrower audiences with a wider one, and unticks the wider ones with a narrower one', () => {
    const team = presetOf('team').accessSettings;
    const wider = toggleCell(team, 'post', 'external', false);
    expect(wider.post).toEqual({ owners: true, managers: true, members: true, entireOrg: true, external: true });
    const narrower = toggleCell(wider, 'post', 'members', false);
    expect(narrower.post).toEqual({ owners: true, managers: true, members: false, entireOrg: false, external: false });
    expect(typeOf({ ...presetOf('team'), accessSettings: wider })).toBe('custom');
  });

  it('never changes the owners, nor a security group’s outside column', () => {
    const matrix = presetOf('public').accessSettings;
    expect(toggleCell(matrix, 'post', 'owners', false)).toBe(matrix);
    expect(isLocked('post', 'external', true)).toBe(true);
    expect(isLocked('contactOwners', 'external', true)).toBe(false);
    expect(toggleCell(matrix, 'viewConversations', 'external', true)).toBe(matrix);
    expect(withoutOutside(toggleCell(matrix, 'post', 'external', false)).post.external).toBe(false);
  });

  it('names the widest audience of a permission', () => {
    const announce = presetOf('announcement_only').accessSettings;
    expect(widest(announce, 'post')).toBe('managers');
    expect(widest(announce, 'viewConversations')).toBe('entireOrg');
  });

  it('says the settings in plain words', () => {
    expect(plainWords(presetOf('public'), 'Northwind Studio', false)).toEqual([
      'Anyone at Northwind Studio can post',
      'Conversations are visible to everyone at Northwind Studio',
      'The member list is visible to everyone at Northwind Studio',
      'Anyone at Northwind Studio can join',
      'Only people in Northwind Studio can be members',
    ]);
    expect(plainWords(presetOf('restricted'), 'Northwind Studio', true).slice(3)).toEqual(['People ask to join and an owner or manager approves', 'Only people in Northwind Studio and other security groups can be members']);
  });
});
