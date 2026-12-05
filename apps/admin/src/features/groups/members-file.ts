import type { GroupMemberInput, GroupRole } from '@yahel/api-client';
import { groupsMessages as m } from './messages';

/** The most members one request can add (backend `GROUP_MEMBERS_MAX_BATCH`). */
export const MEMBERS_MAX = 200;

const csvCell = (value: string) => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** A members file: the template's two columns, one row per member. Cells a spreadsheet would run as a formula are made plain text. */
export function membersFile(rows: readonly { email: string; role: GroupRole }[]) {
  const lines = [[m.upload.headerEmail, m.upload.headerRole], ...rows.map((row) => [row.email, m.members.role[row.role]])];
  return { type: 'text/csv', text: `${lines.map((line) => line.map(csvCell).join(',')).join('\r\n')}\r\n` };
}

/** Splits CSV text into rows of cells, with quoted cells as spreadsheets write them. */
export function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',' || char === ';') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += char;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((one) => one.map((value) => value.trim())).filter((one) => one.some(Boolean));
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const roles: Record<string, GroupRole> = { member: 'member', manager: 'manager', owner: 'owner' };

/** The members a file asks for, or what is wrong with it. A heading row is recognised by a cell that isn't an address. */
export function readMembersFile(text: string): { ok: true; members: GroupMemberInput[] } | { ok: false; problem: string } {
  const rows = csvRows(text.replace(/^\uFEFF/u, ''));
  const body = rows[0] && !EMAIL.test(rows[0][0] ?? '') && !rows[0][0]?.includes('@') ? rows.slice(1) : rows;
  const members: GroupMemberInput[] = [];
  const seen = new Set<string>();
  for (const [index, row] of body.entries()) {
    const line = index + (body === rows ? 1 : 2);
    const email = (row[0] ?? '').toLowerCase();
    if (!EMAIL.test(email)) return { ok: false, problem: m.upload.badEmail(line) };
    const roleText = (row[1] ?? '').toLowerCase();
    const role = roleText ? roles[roleText] : 'member';
    if (!role) return { ok: false, problem: m.upload.badRole(line) };
    if (seen.has(email)) continue;
    seen.add(email);
    members.push({ email, role });
  }
  if (!members.length) return { ok: false, problem: m.upload.noRows };
  if (members.length > MEMBERS_MAX) return { ok: false, problem: m.upload.tooMany(MEMBERS_MAX) };
  return { ok: true, members };
}

/** Hands the browser a file to save. */
export function saveFile(name: string, file: { type: string; text: string }) {
  const url = URL.createObjectURL(new Blob([file.text], { type: file.type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
