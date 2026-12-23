import type { SecurityEvent } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { byDay, dayLabel } from './activity';

const at = (id: string, createdAt: string) => ({ id, createdAt }) as SecurityEvent;
const now = new Date('2026-12-20T12:00:00');

describe('activity by day', () => {
  it('heads today and yesterday as such, with the day written out', () => {
    expect(dayLabel('2026-12-20T10:20:00', now, 'en-GB')).toBe('Today · 20 December 2026');
    expect(dayLabel('2026-12-19T23:59:00', now, 'en-GB')).toBe('Yesterday · 19 December 2026');
    expect(dayLabel('2026-12-12T21:47:00', now, 'en-GB')).toBe('12 December 2026');
  });

  it('groups the newest-first list by day, keeping its order', () => {
    const days = byDay([at('a', '2026-12-20T10:20:00'), at('b', '2026-12-20T10:19:00'), at('c', '2026-12-12T21:47:00'), at('d', '2026-11-25T19:30:00')], now, 'en-GB');
    expect(days.map((day) => [day.label, day.events.map((event) => event.id)])).toEqual([
      ['Today · 20 December 2026', ['a', 'b']],
      ['12 December 2026', ['c']],
      ['25 November 2026', ['d']],
    ]);
  });
});
