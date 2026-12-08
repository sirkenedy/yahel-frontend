import type { BuildingImportRow, ResourceImportRow } from '@yahel/api-client';
import { kindsInFile, resourcesMessages } from './messages';
import { LIMITS } from './naming';

const m = resourcesMessages.upload;
const c = m.columns;

export interface CsvFile {
  type: string;
  text: string;
}

/** A cell as a spreadsheet reads it back: quoted when it holds a separator, and never run as a formula. */
const csvCell = (value: string) => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",;\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

const fileOf = (lines: readonly (readonly string[])[]): CsvFile => ({ type: 'text/csv', text: `${lines.map((line) => line.map(csvCell).join(',')).join('\r\n')}\r\n` });

/** Splits CSV text into rows of cells, with quoted cells as spreadsheets write them. The separator is a comma, or a semicolon where the heading row uses those. */
export function csvRows(text: string): { rows: string[][]; separator: ',' | ';' } {
  const clean = text.replace(/^\uFEFF/u, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const separator = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i]!;
    if (quoted) {
      if (char === '"' && clean[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === separator) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && clean[i + 1] === '\n') i += 1;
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
  // A cell this app saved with a leading ' so a spreadsheet wouldn't run it as a formula reads back as it was.
  const unguarded = (value: string) => (/^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value);
  return { rows: rows.map((one) => one.map((value) => unguarded(value.trim()))).filter((one) => one.some(Boolean)), separator };
}

/** Several values in one cell: "TV screen; Whiteboard". A semicolon or a bar parts them, or a comma in a file whose cells are parted by semicolons. */
const listIn = (cell: string, separator: ',' | ';') =>
  cell
    .split(separator === ',' ? /[;|]/ : /[,|]/)
    .map((value) => value.trim())
    .filter(Boolean);

type Answer<Row> = { ok: true; rows: Row[] } | { ok: false; problem: string };

/** Finds each column by its heading, whatever the order or case. */
function columnsOf(heading: readonly string[], wanted: Record<string, string>, required: readonly string[]): { ok: true; at: Record<string, number> } | { ok: false; problem: string } {
  const names = heading.map((cell) => cell.trim().toLowerCase());
  const at: Record<string, number> = {};
  for (const [key, label] of Object.entries(wanted)) {
    const index = names.indexOf(label.toLowerCase());
    if (index >= 0) at[key] = index;
  }
  const missing = required.find((key) => at[key] === undefined);
  return missing ? { ok: false, problem: m.missingColumn(wanted[missing]!) } : { ok: true, at };
}

const resourceColumns = { name: c.name, kind: c.kind, building: c.building, floor: c.floor, capacity: c.capacity, features: c.features };
const buildingColumns = { name: c.name, code: c.id, country: c.country, state: c.state, city: c.city, street: c.street, postalCode: c.postalCode, floors: c.floors };

/** The blank resources template, or "Your current list" when given rows: name, kind, building, floor, capacity and features. */
export function resourcesFile(rows: readonly ResourceImportRow[] = []): CsvFile {
  return fileOf([
    Object.values(resourceColumns),
    ...rows.map((row) => [row.name, m.kindWords[row.category], row.building, row.floor, row.capacity ? String(row.capacity) : '', (row.features ?? []).join('; ')]),
  ]);
}

/** The rows of a resources file, or the first thing wrong with it, named by its line. A kind or capacity the file gets wrong is named before anything is sent. */
export function readResourcesFile(text: string): Answer<ResourceImportRow> {
  const { rows, separator } = csvRows(text);
  const [heading, ...body] = rows;
  if (!heading) return { ok: false, problem: m.noRows };
  const columns = columnsOf(heading, resourceColumns, ['name', 'kind', 'building', 'floor']);
  if (!columns.ok) return columns;
  if (!body.length) return { ok: false, problem: m.noRows };
  if (body.length > LIMITS.importRows) return { ok: false, problem: m.tooMany(LIMITS.importRows) };
  const cell = (row: readonly string[], key: keyof typeof resourceColumns) => (columns.at[key] === undefined ? '' : (row[columns.at[key]!] ?? ''));
  const out: ResourceImportRow[] = [];
  for (const [index, row] of body.entries()) {
    const line = index + 1;
    for (const key of ['name', 'building', 'floor'] as const) if (!cell(row, key)) return { ok: false, problem: m.missingCell(line, resourceColumns[key]) };
    const kindText = cell(row, 'kind');
    const category = kindsInFile[kindText.toLowerCase()];
    if (!category) return { ok: false, problem: m.badKind(line, kindText) };
    const capacityText = cell(row, 'capacity');
    const capacity = capacityText ? Number(capacityText) : null;
    if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > LIMITS.capacity)) return { ok: false, problem: m.badCapacity(line) };
    out.push({ name: cell(row, 'name'), category, building: cell(row, 'building'), floor: cell(row, 'floor'), ...(category === 'meeting_space' && capacity ? { capacity } : {}), features: listIn(cell(row, 'features'), separator) });
  }
  return { ok: true, rows: out };
}

/** The blank buildings template, or "Your buildings" when given rows: name, ID, country, state, city, street, postal code and floors. */
export function buildingsFile(rows: readonly BuildingImportRow[] = []): CsvFile {
  return fileOf([
    Object.values(buildingColumns),
    ...rows.map((row) => [row.name, row.code ?? '', row.country, row.state ?? '', row.city, row.street ?? '', row.postalCode ?? '', row.floors.join('; ')]),
  ]);
}

/** The rows of a buildings file, or the first thing wrong with it. Countries, states and floors are left to the server to check, row by row. */
export function readBuildingsFile(text: string): Answer<BuildingImportRow> {
  const { rows, separator } = csvRows(text);
  const [heading, ...body] = rows;
  if (!heading) return { ok: false, problem: m.noRows };
  const columns = columnsOf(heading, buildingColumns, ['name', 'country', 'city', 'floors']);
  if (!columns.ok) return columns;
  if (!body.length) return { ok: false, problem: m.noRows };
  if (body.length > LIMITS.importRows) return { ok: false, problem: m.tooMany(LIMITS.importRows) };
  const cell = (row: readonly string[], key: keyof typeof buildingColumns) => (columns.at[key] === undefined ? '' : (row[columns.at[key]!] ?? ''));
  const out: BuildingImportRow[] = [];
  for (const [index, row] of body.entries()) {
    if (!cell(row, 'name')) return { ok: false, problem: m.missingCell(index + 1, buildingColumns.name) };
    const optional = { code: cell(row, 'code').toUpperCase(), state: cell(row, 'state'), street: cell(row, 'street'), postalCode: cell(row, 'postalCode') };
    out.push({
      name: cell(row, 'name'),
      ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value)),
      country: cell(row, 'country'),
      city: cell(row, 'city'),
      floors: listIn(cell(row, 'floors'), separator),
    });
  }
  return { ok: true, rows: out };
}

/** Hands the browser a file to save. */
export function saveFile(name: string, file: CsvFile) {
  const url = URL.createObjectURL(new Blob([file.text], { type: file.type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
