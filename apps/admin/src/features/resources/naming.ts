import { resourcesMessages as m } from './messages';

/** The most characters each field takes, as the backend plan sets them. */
export const LIMITS = {
  resourceName: 60,
  resourceType: 40,
  section: 40,
  description: 300,
  note: 300,
  capacity: 9999,
  buildingName: 60,
  buildingCode: 12,
  buildingDescription: 120,
  city: 80,
  street: 120,
  area: 80,
  postalCode: 20,
  floorName: 20,
  featureName: 40,
  importRows: 500,
  outsideText: 2000,
} as const;

const GROUND = /^(g|gf|ground|ground floor)$/i;

/**
 * A floor's part of a calendar name, as the server makes it (owner's decision): its number when it has one ("Floor 2"
 * is `2`), `G` for a ground floor, otherwise the whole name ("Mezzanine").
 */
export function floorCode(name: string) {
  const trimmed = name.trim();
  if (GROUND.test(trimmed)) return 'G';
  const number = /-?\d+/.exec(trimmed);
  return number ? number[0] : trimmed;
}

/**
 * The client's guess at the name Calendar shows: building, floor code, section and name joined by hyphens, then the
 * capacity whenever it is set (`Trans Amadi-1-Bonny (6)`), as the server makes it. The server's name wins.
 */
export function calendarNameOf(parts: { building: string | null; floor: string | null; section: string; name: string; capacity: number | null }) {
  const base = [parts.building, parts.floor ? floorCode(parts.floor) : null, parts.section.trim(), parts.name.trim() || m.preview.nameWord].filter(Boolean).join('-');
  return parts.capacity ? `${base} (${parts.capacity})` : base;
}

/** Lower-case letters and digits joined by hyphens, accents dropped: "Bonny Island" is `bonny-island`. */
export const slugOf = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** The longest part before the @ a mail address may have. */
const ADDRESS_LOCAL_MAX = 64;

/**
 * The client's guess at a new resource's booking address, as the server makes it: the room's slug (`room` when the name
 * has none), the building ID and the organisation's slug, at Yahel's resource domain
 * (`bonny.phc-tra.northwind@resource.yahel.example`; no building ID without a building). The room part is cut so the part
 * before the @ is at most 64 characters. The server adds `-2` if the address is taken, and its address wins. Without the
 * domain yet, only the part before the @; `null` without the organisation's slug, or with no room left for the name.
 */
export function bookingAddressOf(name: string, buildingCode: string | null, orgSlug: string | null, domain: string | null) {
  if (!orgSlug) return null;
  const tail = [buildingCode, orgSlug]
    .filter(Boolean)
    .map((part) => `.${part!.toLowerCase()}`)
    .join('');
  const budget = ADDRESS_LOCAL_MAX - tail.length;
  const room = budget > 0 ? (slugOf(name) || 'room').slice(0, budget).replace(/-+$/, '') : '';
  if (!room) return null;
  return domain ? `${room}${tail}@${domain.toLowerCase()}` : `${room}${tail}`;
}

/**
 * A building ID made from its name, as the backend plan describes it: the initials of the first three words, or the first
 * three letters of a one-word name, then `-01` ("Port Harcourt office" is `PHO-01`). The server adds `-02` if it is taken.
 */
export function buildingCodeOf(name: string) {
  const words = slugOf(name).split('-').filter(Boolean);
  if (!words.length) return '';
  const letters = words.length > 1 ? words.slice(0, 3).map((word) => word[0]).join('') : words[0]!.slice(0, 3);
  return `${letters.toUpperCase()}-01`;
}

/** A building ID as typed: capitals, digits and hyphens, at most 12. */
export const cleanCode = (typed: string) => typed.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, LIMITS.buildingCode);

export const isCodeValid = (code: string) => /^[A-Z0-9][A-Z0-9-]{0,11}$/.test(code);

/** The floor "Add next floor" adds: a ground floor first, then the next number up ("Floor 3" after "Floor 2"). */
export function nextFloorName(floors: readonly string[]) {
  if (!floors.length) return m.building.groundFloor;
  const numbers = floors.map((floor) => /^(?:floor\s*)?(\d+)$/i.exec(floor.trim())).filter((match): match is RegExpExecArray => match !== null).map((match) => Number(match[1]));
  return m.building.floorN(numbers.length ? Math.max(...numbers) + 1 : 1);
}

/** Whether two floor names are the same floor: case and spaces don't count. */
export const sameFloor = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
