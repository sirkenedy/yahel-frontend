import type { SecurityEvent } from '@yahel/api-client';
import { dayKeyOf, longDayOf } from '../events/events';
import { activityMessages as a } from './messages';

/** One day of the activity list, newest first, under its heading. */
export interface ActivityDay {
  key: string;
  label: string;
  events: SecurityEvent[];
}

/** The day's heading: "Today · 20 December 2026", "Yesterday · …", or the day alone. */
export function dayLabel(iso: string, now: Date, locale: string | null) {
  const day = longDayOf(iso, locale);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const key = dayKeyOf(iso);
  if (key === dayKeyOf(now.toISOString())) return a.today(day);
  if (key === dayKeyOf(yesterday.toISOString())) return a.yesterday(day);
  return day;
}

/** The events by the day they happened in the reader's time zone, in the order they came (newest first). */
export function byDay(events: readonly SecurityEvent[], now: Date, locale: string | null): ActivityDay[] {
  const days: ActivityDay[] = [];
  for (const event of events) {
    const key = dayKeyOf(event.createdAt);
    const day = days.at(-1)?.key === key ? days.at(-1) : undefined;
    if (day) day.events.push(event);
    else days.push({ key, label: dayLabel(event.createdAt, now, locale), events: [event] });
  }
  return days;
}
