import type { ScopeSearch } from './settings';

const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
const tabs = ['units', 'groups', 'users'] as const;

/** The search of Profile editing and Directory contents: the open tab, and the unit, group or person picked in each. */
export const validateScopeSearch = (search: Record<string, unknown>): ScopeSearch => ({
  tab: tabs.find((one) => one === search.tab),
  unit: text(search.unit),
  group: text(search.group),
  user: text(search.user),
});

/** The search of Visibility: the unit picked. */
export const validateUnitSearch = (search: Record<string, unknown>): { unit?: string } => ({ unit: text(search.unit) });
