import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Schemas } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { ConsolePage, FlowButton, FlowIcon, FlowLink, FlowNotice } from '@yahel/ui';
import type { ConsoleCrumb } from '@yahel/ui';
import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type { FocusEvent } from 'react';
import { AddPeopleDone } from './add-people-done';
import type { AddedPerson } from './add-people-done';
import { BATCH_MAX, addressesToCheck, checkedProblem, failureOf, filled, problemsOf, refusalOf, refusedRows, suggestUsername, withSpareRow } from './add-people';
import type { NewPerson, PersonField, RowProblem } from './add-people';
import { addMessages, userMessages } from './messages';
import { domainsQuery, unitsQuery } from './queries';
import { ORGANISATION_UNIT, rootOf, unitsOrRoot } from '../../shared/units';
import { useAddressCheck } from './use-address-check';

const m = { ...addMessages, usersBack: userMessages.usersBack };

type CreateBody = Schemas['CreateMembersDto'];

export interface AddPeoplePageProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
}

/**
 * Adding people with a new address on one of the organisation's verified domains. Addresses are checked as they are
 * typed; a row's own mistakes show once the person leaves it, or when they try to add. Adding is all or nothing.
 */
export function AddPeoplePage({ session, tenantId, organisation, slot, crumbs, crumbsLabel }: AddPeoplePageProps) {
  const queryClient = useQueryClient();
  const domains = useQuery(domainsQuery(session, tenantId));
  const unitList = useQuery(unitsQuery(session, tenantId));
  const units = unitList.data ? unitsOrRoot(unitList.data, tenantId, organisation) : [];
  const verified = (domains.data ?? []).filter((domain) => domain.status === 'verified').sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  const first = verified[0]?.domain ?? '';
  const [rows, setRows] = useState<NewPerson[]>([]);
  const [left, setLeft] = useState<ReadonlySet<number>>(new Set());
  const [tried, setTried] = useState(false);
  const [unit, setUnit] = useState('');
  const [added, setAdded] = useState<AddedPerson[] | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const shownRows = withSpareRow(rows.map((row) => (row.domain ? row : { ...row, domain: first })), first);
  const problems = problemsOf(shownRows);
  const checks = useAddressCheck(session, tenantId, addressesToCheck(shownRows));
  const root = rootOf(units);
  const chosenUnit = units.find((one) => one._id === (unit || root?._id)) ?? null;
  const ready = shownRows.filter(filled).length;

  const problemOf = (row: NewPerson, index: number): RowProblem | undefined => {
    if (!filled(row)) return undefined;
    const own = tried || left.has(index) ? problems[index] : undefined;
    return own ?? checkedProblem(row, checks) ?? row.refused;
  };

  const focusRow = (index: number, field: PersonField) =>
    requestAnimationFrame(() => tableRef.current?.querySelectorAll<HTMLElement>(`[data-field='${field}']`)[index]?.focus());

  const create = useMutation({
    // The answer carries every temporary password: it goes straight to the done screen's state, so the query client never holds it.
    mutationFn: async ({ body, sent }: { body: CreateBody; sent: number[] }) => {
      const answer = await session.admin.tenants.members.create(body);
      setAdded(
        answer.items.map((item, at) => {
          const row = shownRows[sent[at]!]!;
          return { memberId: item.memberId, name: [row.first.trim(), row.last.trim()].filter(Boolean).join(' '), email: item.email, unit: item.ou.name, temporaryPassword: item.temporaryPassword, sentTo: item.sentTo, sendTo: row.sendTo };
        }),
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['users', tenantId, 'members'] });
    },
    onError: (error, { sent }) => {
      const refused = refusedRows(error);
      if (!refused.length) return;
      const next = [...shownRows];
      for (const problem of refused) {
        const at = sent[problem.index];
        if (at === undefined || next[at]!.refused) continue;
        next[at] = { ...next[at]!, refused: refusalOf(problem, next[at]!, at + 1) };
      }
      setRows(next);
      // A taken address comes back without suggestions; asking again brings them.
      void queryClient.invalidateQueries({ queryKey: ['users', tenantId, 'address-check'] });
      focusRow(sent[refused[0]!.index] ?? 0, refused[0]!.field);
    },
  });
  const refusedAll = create.error && !refusedRows(create.error).length ? failureOf(create.error) : null;

  useEffect(() => {
    if (added) document.getElementById('ws-console-title')?.focus();
  }, [added]);

  const change = (index: number, patch: Partial<NewPerson>) => {
    const next = shownRows.map((row, at) => {
      if (at !== index) return row;
      const merged = { ...row, ...patch, refused: undefined };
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
    focusRow(index, 'first');
  };
  const submit = () => {
    if (create.isPending || !first || ready > BATCH_MAX) return;
    setTried(true);
    const sent = shownRows.flatMap((row, index) => (filled(row) ? [index] : []));
    const blocked = sent.map((index) => [index, problems[index] ?? checkedProblem(shownRows[index]!, checks)] as const).find(([, problem]) => problem);
    if (blocked) {
      focusRow(blocked[0], blocked[1]!.field);
      return;
    }
    if (!sent.length) return;
    const ouId = chosenUnit && chosenUnit._id !== ORGANISATION_UNIT ? chosenUnit._id : undefined;
    const people = sent.map((index) => {
      const row = shownRows[index]!;
      return { firstName: row.first.trim(), lastName: row.last.trim() || undefined, username: row.username, domain: row.domain, sendTo: row.sendTo || undefined };
    });
    create.mutate({ body: { ouId, people }, sent });
  };
  const again = () => {
    setRows([]);
    setLeft(new Set());
    setTried(false);
    setAdded(null);
    create.reset();
    focusRow(0, 'first');
  };

  if (added) return <AddPeopleDone session={session} added={added} slot={slot} crumbs={crumbs} crumbsLabel={crumbsLabel} onMore={again} />;

  const pageProblem = tried && !ready ? { text: m.needOne } : ready > BATCH_MAX ? { text: m.tooMany(BATCH_MAX) } : refusedAll;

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
              const problem = problemOf(row, index);
              const bad = problem?.field ?? null;
              const errorId = `${id}-e${index}`;
              const described = (field: PersonField) => (bad === field ? { 'aria-invalid': true, 'aria-describedby': errorId } : { 'aria-invalid': false });
              const suggestions = problem?.suggestions ?? [];
              return (
                <div key={index} role="row" className="add-people__row" onBlur={leave(index)}>
                  <span role="cell">
                    <input className="add-people__cell" data-field="first" type="text" autoComplete="off" placeholder={m.first} aria-label={m.cell(m.first, n)} value={row.first} onChange={(event) => change(index, { first: event.target.value })} {...described('first')} />
                  </span>
                  <span role="cell">
                    <input className="add-people__cell" type="text" autoComplete="off" placeholder={m.last} aria-label={m.cell(m.last, n)} value={row.last} onChange={(event) => change(index, { last: event.target.value })} />
                  </span>
                  <span role="cell" className="add-people__addrcell">
                    <span className="add-people__addr" data-invalid={bad === 'username' || bad === 'domain' || undefined}>
                      <input type="text" data-field="username" autoComplete="off" spellCheck={false} placeholder={m.usernamePlaceholder} aria-label={m.cell(m.username, n)} value={row.username} onChange={(event) => change(index, { username: event.target.value.trim().toLowerCase(), typed: !!event.target.value })} {...described('username')} />
                      <span className="add-people__domain">
                        <select data-field="domain" aria-label={m.domainFor(n)} value={row.domain} onChange={(event) => change(index, { domain: event.target.value })} disabled={verified.length < 2} {...described('domain')}>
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
                    <input className="add-people__cell" data-field="sendTo" type="email" autoComplete="off" placeholder={m.sendToPlaceholder} aria-label={m.cell(m.sendTo, n)} value={row.sendTo} onChange={(event) => change(index, { sendTo: event.target.value.trim() })} {...described('sendTo')} />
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
                        {problem.text}
                        {suggestions.map((suggestion, at) => (
                          <Fragment key={suggestion}>
                            {m.tryBefore(at, suggestions.length)}
                            <button type="button" className="add-people__suggestion" onClick={() => change(index, { username: suggestion, typed: true })}>
                              {suggestion}
                            </button>
                          </Fragment>
                        ))}
                        {suggestions.length ? m.tryEnd : null}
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
                <select value={chosenUnit?._id ?? ''} onChange={(event) => setUnit(event.target.value)}>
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
      {pageProblem ? (
        <p className="add-people__failure" role="alert">
          <FlowIcon name="alert" />
          <span>{pageProblem.text}</span>
          {'billing' in pageProblem && pageProblem.billing ? (
            <FlowLink variant="link" href={`/u/${slot}/billing`}>
              {m.failed.billing}
            </FlowLink>
          ) : null}
        </p>
      ) : null}
      <div className="add-people__actions">
        <FlowLink variant="quiet" href={`/u/${slot}/users`}>
          {m.cancel}
        </FlowLink>
        <FlowButton variant="primary" isDisabled={!first} isPending={create.isPending} pendingLabel={m.adding} onPress={submit}>
          {m.add(ready)}
        </FlowButton>
      </div>
    </ConsolePage>
  );
}
