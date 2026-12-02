import { Link } from 'react-aria-components';
import type { CSSProperties, ReactNode } from 'react';
import { FlowIcon } from '../flow/flow-icon';
import { SelectBox } from './console-controls';

export interface DataTableColumn<Row> {
  id: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** Left out on a narrow screen, where the row shows only its name and the most useful values. */
  secondary?: boolean;
  /** The header is a button that sorts by this column. */
  sortable?: boolean;
  /** The column's share of the table, as the board's grid gives it: "40%". The table never narrows past 720 px on a
   * desktop; it scrolls sideways inside its card instead, so each share is chosen to keep the board's least width there. */
  width?: string;
  /** Left out between phone and desktop widths too, as the boards drop the 2-step column on a tablet. */
  wideOnly?: boolean;
}

export interface DataTableSort {
  columnId: string;
  direction: 'ascending' | 'descending';
  onChange: (next: { columnId: string; direction: 'ascending' | 'descending' }) => void;
}

export interface DataTableProps<Row> {
  /** Names the table: "Users". */
  label: string;
  columns: readonly DataTableColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** Each row opens its own page. The first column becomes the link; the whole row can be pressed. */
  rowHref: (row: Row) => string;
  /** What the row's link is called, when the first cell's text does not name the row on its own. */
  rowLabel?: (row: Row) => string;
  /** Shown in place of the rows when there are none. */
  empty?: ReactNode;
  /** Rows can be ticked to act on several at once. */
  selection?: DataTableSelection<Row>;
  /** Which column the rows are sorted by; the caller sorts them. */
  sort?: DataTableSort;
  /** A line inside the card under the rows: how many are shown. */
  footer?: ReactNode;
}

export interface DataTableSelection<Row> {
  selected: ReadonlySet<string>;
  onChange: (selected: Set<string>) => void;
  /** Names the box in the header: "Select everyone shown". */
  allLabel: string;
  /** Names a row's box: "Select Kofi Mensah". */
  rowLabel: (row: Row) => string;
}

/** A table of things that each open a page of their own: a sticky first column that names the row, tabular figures. */
export function DataTable<Row>({ label, columns, rows, rowKey, rowHref, rowLabel, empty, selection, sort, footer }: DataTableProps<Row>) {
  const [first, ...rest] = columns;
  if (!first) return null;
  // On a tablet the boards drop the wide-only columns and share their space out as a grid's fractions do.
  const share = (width: string | undefined) => (width?.trim().endsWith('%') ? Number.parseFloat(width) : null);
  const tabletShare = 100 - columns.filter((column) => column.wideOnly).reduce((sum, column) => sum + (share(column.width) ?? 0), 0);
  const widthOf = (width: string | undefined) => {
    if (!width) return undefined;
    const percent = share(width);
    return { '--col-wide': width, '--col-tablet': percent === null ? width : `${((percent * 100) / tabletShare).toFixed(2)}%` } as CSSProperties;
  };
  const keys = rows.map(rowKey);
  const ticked = selection ? keys.filter((key) => selection.selected.has(key)).length : 0;
  const tick = (key: string, on: boolean) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (on) next.add(key);
    else next.delete(key);
    selection.onChange(next);
  };
  return (
    <div className="ws-console-table-wrap">
      <div className="ws-console-table-scroll">
      <table className="ws-console-table" aria-label={label}>
        <thead>
          <tr>
            {selection ? (
              <td className="ws-console-table__select">
                <SelectBox
                  label={selection.allLabel}
                  isSelected={rows.length > 0 && ticked === rows.length}
                  isIndeterminate={ticked > 0 && ticked < rows.length}
                  isDisabled={rows.length === 0}
                  onChange={(on) => selection.onChange(on ? new Set([...selection.selected, ...keys]) : new Set([...selection.selected].filter((key) => !keys.includes(key))))}
                />
              </td>
            ) : null}
            {columns.map((column) => {
              const sorted = sort?.columnId === column.id ? sort.direction : undefined;
              return (
                <th key={column.id} scope="col" aria-sort={column.sortable ? (sorted ?? 'none') : undefined} style={widthOf(column.width)} data-secondary={column.secondary || undefined} data-hide-tablet={column.wideOnly || undefined}>
                  {column.sortable && sort ? (
                    <button type="button" className="ws-console-table__sort" onClick={() => sort.onChange({ columnId: column.id, direction: sorted === 'ascending' ? 'descending' : 'ascending' })}>
                      {column.header}
                      <FlowIcon name="arrow-up" />
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} data-picked={selection?.selected.has(rowKey(row)) || undefined}>
              {selection ? (
                <td className="ws-console-table__select">
                  <SelectBox label={selection.rowLabel(row)} isSelected={selection.selected.has(rowKey(row))} onChange={(on) => tick(rowKey(row), on)} />
                </td>
              ) : null}
              <th scope="row" className="ws-console-table__name">
                <Link className="ws-console-table__link" href={rowHref(row)} aria-label={rowLabel?.(row)}>
                  {first.cell(row)}
                </Link>
              </th>
              {rest.map((column) => (
                <td key={column.id} data-secondary={column.secondary || undefined} data-hide-tablet={column.wideOnly || undefined}>
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {rows.length === 0 ? <div className="ws-console-table__empty">{empty}</div> : null}
      {footer ? <div className="ws-console-table__foot">{footer}</div> : null}
    </div>
  );
}
