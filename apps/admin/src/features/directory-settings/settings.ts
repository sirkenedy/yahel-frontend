import type { ContentsValue, CustomDirectory, DirectorySettingKey, PolicySource, PolicyTraceStep, PolicyUnitNode, ProfileEditingValue, VisibilityValue } from '@yahel/api-client';
import { contentsSections, directorySettingsMessages, fieldLabelOf, fieldValueWord, joinNames, profileSections } from './messages';

const m = directorySettingsMessages;

/** The settings set with switches: Profile editing and Directory contents. */
export type SwitchKey = Exclude<DirectorySettingKey, 'visibility'>;
export type SwitchValue = ProfileEditingValue | ContentsValue;

/** Which of Applies to's tabs is open, and what is picked in it. */
export interface ScopeSearch {
  tab?: 'units' | 'groups' | 'users';
  unit?: string;
  group?: string;
  user?: string;
}

/** A setting's switches, in their sections. */
export const sectionsOf = (key: SwitchKey) => (key === 'contents' ? contentsSections : profileSections);

/** The fields of a switch value that are on. */
export const fieldsOn = (value: SwitchValue) => Object.entries(value).flatMap(([field, on]) => (on ? [field] : []));

/** The fields whose switch differs between what is saved and the draft. */
export const changedFields = (saved: SwitchValue, draft: SwitchValue | null) => (draft ? Object.keys(saved).filter((field) => Boolean((saved as unknown as Record<string, boolean>)[field]) !== Boolean((draft as unknown as Record<string, boolean>)[field])) : []);

/** A draft with one switch turned over, or `null` when that brings it back to what is saved. */
export function toggled<V extends SwitchValue>(saved: V, draft: V | null, field: string): V | null {
  const base = { ...(draft ?? saved) } as Record<string, boolean>;
  base[field] = !base[field];
  return changedFields(saved, base as unknown as V).length ? (base as unknown as V) : null;
}

export const sameVisibility = (a: VisibilityValue, b: VisibilityValue) => a.mode === b.mode && (a.mode !== 'custom' || a.directory === b.directory);

type UnitShape = Pick<PolicyUnitNode, 'parent' | 'hasOwnSetting' | 'source' | 'name' | 'isGuest' | 'isRoot'>;

/** The name of whose setting applies: a unit, a group, or the organisation (its root unit). */
export const sourceName = (source: PolicySource, organisation: string, isGuest = false) =>
  source.type === 'default' ? (isGuest ? m.card.guestDefault : m.card.builtInDefault) : (source.unit?.name ?? source.group?.name ?? organisation);

/** The Guests unit always has its own setting: it never follows the organisation, and can't be made to. */
export const hasOwn = (unit: Pick<PolicyUnitNode, 'hasOwnSetting' | 'isGuest' | 'isRoot'>) => !unit.isRoot && (unit.hasOwnSetting || unit.isGuest);

/** Whether "Use <parent>'s setting" is offered: a unit with its own setting, but never the organisation or Guests. */
export const canUseParent = (unit: Pick<PolicyUnitNode, 'hasOwnSetting' | 'isGuest' | 'isRoot' | 'parent'>) => Boolean(unit.parent) && !unit.isRoot && !unit.isGuest && unit.hasOwnSetting;

/** Whether saving gives the unit its own setting for the first time: a unit that follows another, never Guests. */
export const willGetOwn = (unit: Pick<PolicyUnitNode, 'hasOwnSetting' | 'isGuest' | 'isRoot' | 'parent'>) => Boolean(unit.parent) && !hasOwn(unit);

/** The tag beside a unit's name, as the UI words it: the top level, its own setting ("Different from" its direct parent, whatever the values), or whose it follows. */
export function unitTag(unit: UnitShape, organisation: string): { text: string; tone: 'info' | 'warning' | 'neutral' } {
  if (unit.isRoot || !unit.parent) return { text: m.card.topLevel, tone: 'info' };
  if (hasOwn(unit)) return { text: m.card.differentFrom(unit.parent.name), tone: 'warning' };
  return { text: m.card.sameAs(sourceName(unit.source, organisation)), tone: 'neutral' };
}

/** The sentence under a unit's name on a switches page. */
export function unitIntro(key: SwitchKey, unit: UnitShape, organisation: string) {
  if (key === 'contents' && unit.isGuest) return m.card.introGuestsContents(organisation);
  if (unit.isGuest) return m.card.introGuests(organisation);
  if (unit.isRoot || !unit.parent) return m.card.introTop(organisation);
  if (unit.hasOwnSetting) return m.card.introOwn(unit.name);
  return m.card.introFollows(sourceName(unit.source, organisation), unit.name);
}

/** The sentence under a unit's name on Visibility. */
export function visibilityIntro(unit: UnitShape, organisation: string, mode?: VisibilityValue['mode']) {
  if (unit.isGuest) return mode === undefined || mode === 'none' ? m.visibility.introGuests : m.card.introGuests(organisation);
  if (unit.isRoot || !unit.parent) return m.visibility.introTop(organisation);
  if (unit.hasOwnSetting) return m.card.introOwn(unit.name);
  return m.visibility.introFollows(sourceName(unit.source, organisation), unit.name);
}

/** What the save bar says: how many switches changed, and that a following unit will get its own setting. */
export function saveStatus(changes: number, willOwn: string | null, notSetGroup: boolean) {
  if (!changes && notSetGroup) return m.save.notSet;
  return [m.save.count(changes), ...(willOwn ? [m.save.willOwn(willOwn)] : [])].join(' · ');
}

export interface TraceRow {
  n: number;
  type: 'group' | 'unit';
  id: string;
  title: string;
  detail: string;
  applies: boolean;
  /** The built-in default: nothing to open. */
  isDefault?: boolean;
}

/** "Why this applies", worded: the person's groups in priority order, then their unit and the units above it, the winning step marked. */
export function traceRows(trace: readonly PolicyTraceStep[], ownUnitId: string | null, isGuest = false): TraceRow[] {
  const winner = trace.find((step) => step.applies) ?? null;
  const firstSetGroup = trace.find((step) => step.type === 'group' && step.hasSetting) ?? null;
  return trace.map((step, index) => {
    if (step.type === 'default') return { n: index + 1, type: 'unit' as const, id: '', title: isGuest ? m.why.defaultGuest : m.why.defaultAll, detail: isGuest ? m.why.defaultGuestDetail : m.why.defaultAllDetail, applies: step.applies, isDefault: true };
    const ref = step.type === 'group' ? step.group : step.unit;
    const name = ref?.name ?? '';
    const isGroup = step.type === 'group';
    const isTop = step.type === 'organisation';
    const title = isGroup ? m.why.group(name) : isTop ? name : m.why.unit(name);
    let detail: string;
    if (isGroup) detail = !step.hasSetting ? m.why.groupNotSet : step.applies ? m.why.groupWins(step.priority ?? 1) : m.why.groupLoses(firstSetGroup?.group?.name ?? '');
    else if (!step.hasSetting) detail = isGuest ? m.why.guestsNone : m.why.unitNone;
    else if (step.applies) detail = ref?._id === ownUnitId ? m.why.unitOwn : m.why.unitNearest;
    else detail = winner?.type === 'group' ? m.why.unitLosesToGroup : m.why.unitLosesToUnit;
    return { n: index + 1, type: isGroup ? 'group' : 'unit', id: ref?._id ?? '', title, detail, applies: step.applies };
  });
}

/** One line of a "what changes" list: the field and its value before and after. */
export interface ChangeRow {
  label: string;
  from: string;
  to: string;
}

/** A switch setting's changes, worded. */
export const switchChangeRows = (key: SwitchKey, changes: readonly { field: string; from: unknown; to: unknown }[]): ChangeRow[] =>
  changes.map((change) => ({ label: fieldLabelOf(change.field), from: fieldValueWord(key === 'contents', Boolean(change.from)), to: fieldValueWord(key === 'contents', Boolean(change.to)) }));

/** How a Visibility value reads in a "what changes" list: "Everyone in Northwind Studio", "Directory: Client-facing teams". */
export function visibilityWord(value: VisibilityValue, directories: readonly Pick<CustomDirectory, '_id' | 'name'>[], organisation: string) {
  if (value.mode !== 'custom') return m.visibility.words(organisation)[value.mode];
  const directory = directories.find((one) => one._id === value.directory);
  return directory ? m.inherit.directory(directory.name) : m.visibility.words(organisation).custom;
}

/** The units a search finds, by name, each with the path of units above it: "Northwind Studio › Lagos office". */
export function findUnits(units: readonly PolicyUnitNode[], query: string) {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return [];
  const byId = new Map(units.map((unit) => [unit._id, unit]));
  const pathOf = (unit: PolicyUnitNode) => {
    const names: string[] = [];
    for (let up = unit.parent ? byId.get(unit.parent._id) : undefined; up; up = up.parent ? byId.get(up.parent._id) : undefined) names.unshift(up.name);
    return names.join(' › ');
  };
  return units.filter((unit) => unit.name.toLowerCase().includes(wanted)).map((unit) => ({ unit, path: pathOf(unit) }));
}

/** The directories a search finds, by name or by one of their groups' names. */
export const findDirectories = (directories: readonly CustomDirectory[], query: string) => {
  const wanted = query.trim().toLowerCase();
  return wanted ? directories.filter((one) => [one.name, ...one.groups.map((group) => group.name)].join(' ').toLowerCase().includes(wanted)) : [...directories];
};

/** The longest a directory's name may be. */
export const DIRECTORY_NAME_LIMIT = 30;
/** The search shows once there are more directories than this. */
export const DIRECTORY_SEARCH_FROM = 5;

/** The first problem with a directory form, in the order the page says them, or `null`. */
export function directoryProblem(form: { id: string | null; name: string; groups: readonly unknown[] }, directories: readonly Pick<CustomDirectory, '_id' | 'name'>[]) {
  const name = form.name.trim();
  if (!name) return m.form.nameMissing;
  if (!form.groups.length) return m.form.groupsMissing;
  if (directories.some((one) => one._id !== form.id && one.name.toLowerCase() === name.toLowerCase())) return m.form.nameTaken;
  return null;
}

/** "Finance, Lagos office". */
export const groupNames = (directory: Pick<CustomDirectory, 'groups'>) => directory.groups.map((group) => group.name).join(', ');

/** "Used by Lagos office and Design team", or nothing. */
export const usedByText = (directory: Pick<CustomDirectory, 'usedBy'>) => (directory.usedBy.length ? m.visibility.usedBy(directory.usedBy.map((unit) => unit.name)) : undefined);

/** The overview's "Set differently in": units by name, then how many groups. */
export const elsewhereText = (units: readonly { name: string }[], groupCount: number) => (units.length || groupCount ? m.overview.elsewhere(units.map((unit) => unit.name), groupCount) : m.overview.nowhereElse);

export { joinNames };
