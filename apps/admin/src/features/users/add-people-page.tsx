import { useQuery } from '@tanstack/react-query';
import type { Session } from '@yahel/auth';
import { ConsolePage, FlowButton, FlowIcon, FlowLink, FlowNotice } from '@yahel/ui';
import type { ConsoleCrumb } from '@yahel/ui';
import { useId, useRef, useState } from 'react';
import type { FocusEvent } from 'react';
import { addMessages, userMessages } from './messages';

const m = { ...addMessages, usersBack: userMessages.usersBack };
import { domainsQuery, unitsQuery } from './queries';
import { rootOf, unitsOrRoot } from './units';

export interface NewPerson {
  first: string;
  last: string;
  username: string;
  /** Whether the username was typed rather than suggested from the name. */
  typed: boolean;
  domain: string;
  sendTo: string;
}

const blank = (domain: string): NewPerson => ({ first: '', last: '', username: '', typed: false, domain, sendTo: '' });
const filled = (row: NewPerson) => !!(row.first || row.last || row.username || row.sendTo);

/** The address a name suggests: "Femi Adebayo" becomes "femi.adebayo". */
export const suggestUsername = (first: string, last: string) =>
  [first, last]
    .map((part) => part.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ''))
    .filter(Boolean)
    .join('.');

/** What is wrong with each filled row, by row index. */
export const problemsOf = (rows: readonly NewPerson[]) => {
  const problems: Record<number, string> = {};
  rows.forEach((row, index) => {
    if (!filled(row)) return;
    const n = index + 1;
    if (!row.first.trim()) problems[index] = m.needFirst(n);
    else if (!/^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/.test(row.username)) problems[index] = m.badUsername(n);
    else if (row.sendTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.sendTo)) problems[index] = m.badEmail(n);
  });
  return problems;
};

/** Rows typed in, with one empty row always waiting at the end. */
export const withSpareRow = (rows: NewPerson[], domain: string) => (rows.length && !filled(rows[rows.length - 1]!) ? rows : [...rows, blank(domain)]);

/** Which field of a row a problem is about, so that field is the one marked. */
const fieldOf = (row: NewPerson): 'first' | 'username' | 'sendTo' => (!row.first.trim() ? 'first' : !/^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/.test(row.username) ? 'username' : 'sendTo');

export interface AddPeoplePageProps {
  session: Session;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
}

/**
 * Adding people with a new address on the organisation's domain. The form is as designed, but creating such
 * accounts has no endpoint yet, so the last step is disabled and says so (backend gap). A row is checked once
 * the person leaves it, not while they type.
 */
export function AddPeoplePage({ session, tenantId, organisation, slot, crumbs, crumbsLabel }: AddPeoplePageProps) {
  const domains = useQuery(domainsQuery(session, tenantId));
  const unitList = useQuery(unitsQuery(session, tenantId));
  const units = unitList.data ? unitsOrRoot(unitList.data, tenantId, organisation) : [];
  const verified = (domains.data ?? []).filter((domain) => domain.status === 'verified').sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  const first = verified[0]?.domain ?? '';
  const [rows, setRows] = useState<NewPerson[]>([]);
  const [left, setLeft] = useState<ReadonlySet<number>>(new Set());
  const [unit, setUnit] = useState('');
  const tableRef = useRef<HTMLDivElement>(null);
  const laterId = useId();
  const id = useId();
  const shownRows = withSpareRow(rows.map((row) => (row.domain ? row : { ...row, domain: first })), first);
  const problems = problemsOf(shownRows);
  const ready = shownRows.filter((row, index) => filled(row) && !problems[index]).length;
  const root = rootOf(units);

  const change = (index: number, patch: Partial<NewPerson>) => {
    const next = shownRows.map((row, at) => {
      if (at !== index) return row;
      const merged = { ...row, ...patch };
      return merged.typed ? merged : { ...merged, username: suggestUsername(merged.first, merged.last) };
    });
    setRows(withSpareRow(next, first));
  };
  const leave = (index: number) => (event: FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setLeft(new Set([...left, index]));
  };
  const remove = (index: number) => {
    setRows(withSpareRow(shownRows.filter((_, at) => at !== index), first));
    setLeft(new Set([...left].filter((at) => at !== index).map((at) => (at > index ? at - 1 : at))));
    requestAnimationFrame(() => tableRef.current?.querySelectorAll<HTMLInputElement>('[data-first]')[index]?.focus());
  };

  return (
    <ConsolePage wide back={{ href: `/u/${slot}/users`, label: m.usersBack }} crumbs={[...crumbs, { label: m.title }]} crumbsLabel={crumbsLabel} title={m.title} lede={m.lede} ledeLook="prose">
      {domains.data && !first ? <FlowNotice tone="warning">{m.noDomain}</FlowNotice> : null}
      <div className="add-people">
        <div className="add-people__scroll">
          <div ref={tableRef} role="table" className="add-people__table" aria-label={m.rows}>
            <div role="row" className="add-people__head">
              <span role="columnheader">{m.first}</span>
              <span role="columnheader">
                {m.last} <span className="add-people__note">· {m.optional}</span>
              </span>
              <span role="columnheader">{m.username}</span>
              <span role="columnheader">
                {m.sendTo} <span className="add-people__note">· {m.optional}</span>
              </span>
              <span role="columnheader">
                <span className="ws-console-hidden">{m.removeLabel}</span>
              </span>
            </div>
            {shownRows.map((row, index) => {
              const n = index + 1;
              const problem = left.has(index) ? problems[index] : undefined;
              const bad = problem ? fieldOf(row) : null;
              const errorId = `${id}-e${index}`;
              const described = (field: 'first' | 'username' | 'sendTo') => (bad === field ? { 'aria-invalid': true, 'aria-describedby': errorId } : { 'aria-invalid': false });
              return (
                <div key={index} role="row" className="add-people__row" onBlur={leave(index)}>
                  <span role="cell">
                    <input className="add-people__cell" data-first="" type="text" autoComplete="off" placeholder={m.first} aria-label={m.cell(m.first, n)} value={row.first} onChange={(event) => change(index, { first: event.target.value })} {...described('first')} />
                  </span>
                  <span role="cell">
                    <input className="add-people__cell" type="text" autoComplete="off" placeholder={m.last} aria-label={m.cell(m.last, n)} value={row.last} onChange={(event) => change(index, { last: event.target.value })} />
                  </span>
                  <span role="cell" className="add-people__addrcell">
                    <span className="add-people__addr" data-invalid={bad === 'username' || undefined}>
                      <input type="text" autoComplete="off" spellCheck={false} placeholder={m.usernamePlaceholder} aria-label={m.cell(m.username, n)} value={row.username} onChange={(event) => change(index, { username: event.target.value.trim().toLowerCase(), typed: !!event.target.value })} {...described('username')} />
                      <span className="add-people__domain">
                        <select aria-label={m.domainFor(n)} value={row.domain} onChange={(event) => change(index, { domain: event.target.value })} disabled={verified.length < 2}>
                          {verified.map((domain) => (
                            <option key={domain._id} value={domain.domain}>
                              {m.at(domain.domain)}
                            </option>
                          ))}
                        </select>
                        <FlowIcon name="chevron-down" />
                      </span>
                    </span>
                  </span>
                  <span role="cell">
                    <input className="add-people__cell" type="email" autoComplete="off" placeholder={m.sendToPlaceholder} aria-label={m.cell(m.sendTo, n)} value={row.sendTo} onChange={(event) => change(index, { sendTo: event.target.value.trim() })} {...described('sendTo')} />
                  </span>
                  <span role="cell" className="add-people__rm">
                    {filled(row) ? (
                      <FlowButton variant="round" aria-label={m.remove(n)} onPress={() => remove(index)}>
                        <FlowIcon name="close" />
                      </FlowButton>
                    ) : null}
                  </span>
                  {problem ? (
                    <span role="cell" className="add-people__problem">
                      <FlowIcon name="alert" />
                      <span id={errorId} role="alert">
                        {problem}
                      </span>
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
        <div className="add-people__foot">
          {units.length ? (
            <label className="add-people__unit">
              <span>{m.unit}</span>
              <span className="add-people__pill">
                <FlowIcon name="folder" />
                <select value={unit || root?._id || ''} onChange={(event) => setUnit(event.target.value)}>
                  {units.map((one) => (
                    <option key={one._id} value={one._id}>
                      {one.name}
                    </option>
                  ))}
                </select>
                <FlowIcon name="chevron-down" />
              </span>
            </label>
          ) : (
            <span />
          )}
          <span className="add-people__ready">{ready ? m.ready(ready) : m.none}</span>
        </div>
      </div>
      <div className="add-people__actions">
        <FlowLink variant="quiet" href={`/u/${slot}/users`}>
          {m.cancel}
        </FlowLink>
        <FlowButton variant="primary" isDisabled aria-describedby={laterId}>
          {m.add(ready)}
        </FlowButton>
        <span id={laterId} className="ws-console-hidden">
          {m.later}
        </span>
      </div>
    </ConsolePage>
  );
}
