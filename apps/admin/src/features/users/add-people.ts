import { isApiError } from '@yahel/api-client';
import type { MemberAddressCheck, MemberRowProblem } from '@yahel/api-client';
import { addMessages as m } from './messages';

export type PersonField = 'first' | 'username' | 'domain' | 'sendTo';

/** What is wrong with a row and which field it is about. A taken address offers the free usernames close to it. */
export interface RowProblem {
  field: PersonField;
  text: string;
  suggestions?: readonly string[];
}

export interface NewPerson {
  first: string;
  last: string;
  username: string;
  /** Whether the username was typed rather than suggested from the name. */
  typed: boolean;
  domain: string;
  sendTo: string;
  /** What the server refused about this row when people were last added; dropped once the row changes. */
  refused?: RowProblem;
}

/** The most people one request may add (the backend's batch limit). */
export const BATCH_MAX = 50;

const USERNAME = /^[a-z0-9]+(\.[a-z0-9]+)*$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const blank = (domain: string): NewPerson => ({ first: '', last: '', username: '', typed: false, domain, sendTo: '' });
export const filled = (row: NewPerson) => !!(row.first || row.last || row.username || row.sendTo);
export const addressOf = (row: Pick<NewPerson, 'username' | 'domain'>) => `${row.username}@${row.domain}`;
const usernameOf = (address: string) => address.slice(0, address.lastIndexOf('@'));

/** Whether the server would take the username at all: 4 to 30 letters, numbers and single inner full stops. */
export const wellFormed = (username: string) => username.length >= 4 && username.length <= 30 && USERNAME.test(username);

/** The address a name suggests: "Femi Adebayo" becomes "femi.adebayo". */
export const suggestUsername = (first: string, last: string) =>
  [first, last]
    .map((part) => part.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ''))
    .filter(Boolean)
    .join('.');

/** Rows typed in, with one empty row always waiting at the end. */
export const withSpareRow = (rows: NewPerson[], domain: string) => (rows.length && !filled(rows[rows.length - 1]!) ? rows : [...rows, blank(domain)]);

/** What is wrong with each filled row that can be told without asking the server, by row index. */
export const problemsOf = (rows: readonly NewPerson[]) => {
  const problems: Record<number, RowProblem> = {};
  const seen = new Map<string, number>();
  rows.forEach((row, index) => {
    if (!filled(row)) return;
    const n = index + 1;
    const earlier = seen.get(addressOf(row));
    if (row.username && earlier === undefined) seen.set(addressOf(row), n);
    if (!row.first.trim()) problems[index] = { field: 'first', text: m.needFirst(n) };
    else if (!row.username) problems[index] = { field: 'username', text: m.needUsername(n) };
    else if (!USERNAME.test(row.username)) problems[index] = { field: 'username', text: m.badUsername(n) };
    else if (!wellFormed(row.username)) problems[index] = { field: 'username', text: m.usernameLength(n) };
    else if (earlier !== undefined) problems[index] = { field: 'username', text: m.sameAs(n, earlier) };
    else if (row.sendTo && !EMAIL.test(row.sendTo)) problems[index] = { field: 'sendTo', text: m.badEmail(n) };
  });
  return problems;
};

/** The addresses worth asking the server about: well formed, on a domain, each once. */
export const addressesToCheck = (rows: readonly NewPerson[]) =>
  [...new Set(rows.filter((row) => row.domain && wellFormed(row.username)).map(addressOf))].sort().slice(0, BATCH_MAX);

/** What the address check said is wrong with a row, if anything. */
export const checkedProblem = (row: NewPerson, checks: ReadonlyMap<string, MemberAddressCheck>): RowProblem | undefined => {
  const check = checks.get(addressOf(row));
  if (!check || check.available) return undefined;
  if (check.code === 'DOMAIN_NOT_VERIFIED') return { field: 'domain', text: m.domainNotVerified(row.domain) };
  return { field: 'username', text: m.taken(check.address), suggestions: check.suggestions.map(usernameOf) };
};

const isRowProblem = (value: unknown): value is MemberRowProblem =>
  typeof value === 'object' && value !== null && typeof (value as MemberRowProblem).index === 'number' && ['username', 'domain', 'sendTo'].includes((value as MemberRowProblem).field);

/** The rows a refusal names (`meta.rows`), by their place in the batch that was sent. */
export const refusedRows = (error: unknown): MemberRowProblem[] => {
  if (!isApiError(error) || !Array.isArray(error.details.rows)) return [];
  return error.details.rows.filter(isRowProblem);
};

/** A refused row in the person's words. The first problem the server names for a row is the one shown. */
export const refusalOf = (problem: MemberRowProblem, row: NewPerson, n: number): RowProblem => {
  if (problem.field === 'domain') return { field: 'domain', text: m.domainNotVerified(row.domain) };
  if (problem.field === 'username') return { field: 'username', text: m.taken(addressOf(row)) };
  return { field: 'sendTo', text: row.sendTo ? m.badSendTo(n) : m.noSendTo(n) };
};

const numberOf = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** What to say about a refusal that is about the whole batch rather than its rows. */
export const failureOf = (error: unknown): { text: string; billing?: boolean } => {
  if (!isApiError(error)) return { text: m.failed.server };
  if (error.status === 0) return { text: m.failed.offline };
  switch (error.code) {
    case 'SEAT_LIMIT_REACHED': {
      const used = numberOf(error.details.used);
      const limit = numberOf(error.details.limit);
      return { text: used !== null && limit !== null ? m.failed.seats(used, limit) : m.failed.seatsUnknown };
    }
    case 'TRIAL_SEAT_LIMIT_EXCEEDED':
      return { text: m.failed.trialSeats(numberOf(error.details.maxSeats)) };
    case 'SUBSCRIPTION_REQUIRED':
      return { text: m.failed.subscription, billing: true };
    case 'FORBIDDEN':
      return { text: m.failed.forbidden };
    case 'RESOURCE_NOT_FOUND':
      return { text: m.failed.unit };
    case 'VALIDATION_ERROR':
      return { text: m.failed.rows };
    default:
      return { text: error.status === 402 ? m.failed.subscription : m.failed.server, billing: error.status === 402 || undefined };
  }
};
