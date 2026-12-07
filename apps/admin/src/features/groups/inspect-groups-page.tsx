import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { GroupMembershipPath, GroupMembershipScope } from '@yahel/api-client';
import { Choice, ChoiceGroup, ConsolePage, FlowButton, FlowChip, FlowChips, FlowIcon, FlowNotice } from '@yahel/ui';
import { useId, useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { groupsMessages as m } from './messages';
import type { GroupsPageProps } from './page-props';
import { groupQuery, groupSearchQuery, inspectCheckQuery, inspectGroupsQuery, inspectMembersQuery, peopleSearchQuery } from './queries';
import { useDebouncedValue } from './use-debounced-value';
import './groups.css';

type Kind = 'check' | 'groups' | 'members';
const kinds: readonly Kind[] = ['check', 'groups', 'members'];

interface Picked {
  id: string;
  name: string;
  detail: string;
}

interface Search {
  key: number;
  kind: Kind | null;
  person: Picked | null;
  group: Picked | null;
  deep: boolean;
  /** The search as it was run; changing anything clears it. */
  ran: { person: Picked | null; group: Picked | null; scope: GroupMembershipScope } | null;
  problem: string | null;
}

let made = 0;
const blank = (group: Picked | null = null): Search => ({ key: ++made, kind: null, person: null, group, deep: true, ran: null, problem: null });
const howOf = (how: GroupMembershipPath | null | undefined) => (how && how !== 'direct' ? (how.via.name ?? m.inspect.viaUnknown) : null);

/** Picks one person or one group by typing; once picked it shows as a card with a way to clear it. */
function OnePicker({ session, tenantId, kind, label, value, onChange }: { session: AdminSession; tenantId: string; kind: 'person' | 'group'; label: string; value: Picked | null; onChange: (next: Picked | null) => void }) {
  const id = useId();
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query.trim(), 250);
  const people = useQuery({ ...peopleSearchQuery(session, tenantId, search), enabled: kind === 'person' && search.length > 0 && !value });
  const groups = useQuery({ ...groupSearchQuery(session, tenantId, search), enabled: kind === 'group' && search.length > 0 && !value });
  const options: Picked[] =
    kind === 'person'
      ? (people.data?.items ?? []).map((one) => ({ id: one._id, name: one.person?.displayName || one.person?.email || '', detail: `${one.person?.email ?? ''}${one.type === 'guest' ? ` · ${m.inspect.guest}` : ''}` }))
      : (groups.data?.items ?? []).map((one) => ({ id: one._id, name: one.name, detail: one.email }));
  const busy = kind === 'person' ? people.isFetching : groups.isFetching;
  if (value)
    return (
      <div className="groups-pick" data-picked>
        <span className="groups-pick__icon" aria-hidden="true">
          <FlowIcon name={kind === 'person' ? 'person' : 'people-outline'} />
        </span>
        <span className="groups-pick__text">
          <span className="ws-console-hidden">{label}: </span>
          <span className="groups-pick__name">{value.name}</span>
          <span className="groups-pick__detail">{value.detail}</span>
        </span>
        <FlowButton variant="round" aria-label={m.inspect.clear(value.name)} onPress={() => onChange(null)}>
          <FlowIcon name="close" />
        </FlowButton>
      </div>
    );
  return (
    <div className="groups-pick">
      <label className="ws-console-hidden" htmlFor={id}>
        {label}
      </label>
      <div className="ws-console-searchfield">
        <FlowIcon name="search" />
        <input id={id} type="search" autoComplete="off" spellCheck={false} placeholder={kind === 'person' ? m.inspect.personPlaceholder : m.inspect.groupPlaceholder} value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      {search ? (
        <ul className="groups-pick__list" aria-label={m.inspect.matches} aria-busy={busy || undefined}>
          {options.length ? (
            options.slice(0, 5).map((option) => (
              <li key={option.id}>
                <button
                  type="button"
                  className="groups-pick__option"
                  onClick={() => {
                    onChange(option);
                    setQuery('');
                  }}
                >
                  <span className="groups-pick__name">{option.name}</span>
                  <span className="groups-pick__detail">{option.detail}</span>
                </button>
              </li>
            ))
          ) : (
            <li className="groups-pick__none" role="status">
              {busy ? m.inspect.searching : m.inspect.noMatch}
            </li>
          )}
        </ul>
      ) : null}
    </div>
  );
}

/** What one search found. */
function Result({ session, tenantId, slot, n, search }: { session: AdminSession; tenantId: string; slot: string; n: number; search: Search }) {
  const navigate = useNavigate();
  const ran = search.ran!;
  const check = useQuery({ ...inspectCheckQuery(session, tenantId, ran.group?.id ?? '', ran.person?.id ?? '', ran.scope), enabled: search.kind === 'check' });
  const groups = useInfiniteQuery({ ...inspectGroupsQuery(session, tenantId, ran.person?.id ?? '', ran.scope), enabled: search.kind === 'groups' });
  const members = useInfiniteQuery({ ...inspectMembersQuery(session, tenantId, ran.group?.id ?? '', ran.scope), enabled: search.kind === 'members' });
  const asked = search.kind === 'check' ? check : search.kind === 'groups' ? groups : members;
  if (!asked.data && asked.isError)
    return (
      <FlowNotice tone="danger" actions={<FlowButton onPress={() => void asked.refetch()}>{m.tryAgain}</FlowButton>}>
        {m.inspect.failed}
      </FlowNotice>
    );
  if (!asked.data) return <div role="status" aria-label={m.loading} className="ws-skeleton groups-result__wait" />;
  const openGroup = (groupId: string, tab?: 'members') => void navigate({ to: '/u/$slot/groups/$groupId', params: { slot, groupId }, search: { tab } });

  if (search.kind === 'check' && check.data) {
    const via = howOf(check.data.how);
    const yes = check.data.isMember;
    return (
      <section className="groups-verdict" data-tone={yes ? 'success' : 'warning'} aria-label={m.inspect.results(n)} role="status">
        <FlowIcon name={yes ? 'person-add' : 'info'} />
        <span className="groups-verdict__text">
          <span className="groups-verdict__title">{yes ? m.inspect.yes(ran.person!.name, ran.group!.name, via) : m.inspect.no(ran.person!.name, ran.group!.name)}</span>
          <span>{yes && check.data.role ? m.inspect.role(m.members.role[check.data.role], via) : m.inspect.addHint}</span>
        </span>
        <FlowButton variant="quiet" size="small" onPress={() => openGroup(ran.group!.id, yes ? undefined : 'members')}>
          {m.inspect.openGroup}
        </FlowButton>
      </section>
    );
  }

  const list = search.kind === 'groups' ? groups : members;
  const first = list.data?.pages[0]?.meta;
  const rows =
    search.kind === 'groups'
      ? (groups.data?.pages ?? []).flatMap((page) => page.items).map((row) => ({ key: row.group._id, name: row.group.name, detail: row.group.email, role: m.members.role[row.role], how: howOf(row.how), href: `/u/${slot}/groups/${row.group._id}` }))
      : (members.data?.pages ?? [])
          .flatMap((page) => page.items)
          .filter((row) => row.kind !== 'group')
          .map((row) => ({ key: row.subject, name: row.isExternal && row.kind === 'user' ? m.inspect.guestSuffix(row.name ?? row.email ?? '') : (row.name ?? row.email ?? m.members.formerName), detail: row.email ?? '', role: m.members.role[row.role], how: row.via ? (row.via.name ?? m.inspect.viaUnknown) : null, href: row.memberId ? `/u/${slot}/users/${row.memberId}` : null }));
  // A group's direct members include nested groups, which this list leaves out of the people it counts.
  const total = !first ? rows.length : search.kind === 'groups' ? first.total : first.total - (members.data?.pages[0]?.meta.counts.groups ?? 0);
  const head = search.kind === 'groups' ? m.inspect.groupsHead(total, ran.person!.name) : m.inspect.membersHead(total, ran.group!.name);
  return (
    <section className="groups-result" aria-label={m.inspect.results(n)}>
      <p className="groups-result__head" role="status">
        {head}
      </p>
      {rows.length ? (
        <div className="ws-console-table-wrap">
          <table className="ws-console-table groups-result__table" aria-label={head}>
            <thead>
              <tr>
                <th scope="col">{search.kind === 'groups' ? m.inspect.columns.group : m.inspect.columns.person}</th>
                <th scope="col">{m.inspect.columns.role}</th>
                <th scope="col">{m.inspect.columns.how}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <th scope="row">
                    <span className="groups-name__text">
                      {row.href ? (
                        <a className="groups-result__link" href={row.href}>
                          {row.name}
                        </a>
                      ) : (
                        <span className="groups-name__title">{row.name}</span>
                      )}
                      <span className="groups-name__sub">{row.detail}</span>
                    </span>
                  </th>
                  <td>{row.role}</td>
                  <td>{row.how ? m.inspect.through(row.how) : m.inspect.direct_}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : !list.hasNextPage ? (
        <p className="groups-card__sub">{search.kind === 'groups' ? m.inspect.noGroups(search.deep) : m.inspect.noPeople}</p>
      ) : null}
      {list.isFetchNextPageError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.fetchNextPage()}>{m.tryAgain}</FlowButton>}>
          {search.kind === 'groups' ? m.list.moreFailed : m.members.moreFailed}
        </FlowNotice>
      ) : list.hasNextPage ? (
        <div className="groups-more">
          <FlowButton variant="quiet" onPress={() => void list.fetchNextPage()} isPending={list.isFetchingNextPage} pendingLabel={m.list.loadingMore}>
            {m.list.showMore}
          </FlowButton>
        </div>
      ) : null}
    </section>
  );
}

/** Inspect groups: is someone in a group, which groups is someone in, and who's in a group, directly or through other groups. */
export function InspectGroupsPage({ session, tenantId, slot, crumbs, crumbsLabel, groupId }: GroupsPageProps & { groupId?: string }) {
  const start = useQuery({ ...groupQuery(session, tenantId, groupId ?? ''), enabled: Boolean(groupId) });
  const [searches, setSearches] = useState<Search[]>(() => [blank()]);
  const [seeded, setSeeded] = useState(false);
  // Opened from a group's page: the first search is "Who's in a group?" for that group, ready to run.
  if (start.data && !seeded) {
    setSeeded(true);
    setSearches([{ ...blank({ id: start.data._id, name: start.data.name, detail: start.data.email }), kind: 'members' }, blank()]);
  }
  const update = (key: number, patch: Partial<Search>, keepRun = false) =>
    setSearches((all) => {
      const next = all.map((one) => (one.key === key ? { ...one, ...patch, ...(keepRun ? {} : { ran: null }) } : one));
      // Each search started adds a fresh one below.
      return next.at(-1)?.kind ? [...next, blank()] : next;
    });
  const remove = (key: number) =>
    setSearches((all) => {
      const next = all.filter((one) => one.key !== key);
      return next.length && !next.at(-1)!.kind ? next : [...next, blank()];
    });
  const run = (search: Search) => {
    const ready = search.kind === 'check' ? search.person && search.group : search.kind === 'groups' ? search.person : search.group;
    if (!ready || !search.kind) return update(search.key, { problem: search.kind ? m.inspect.choose[search.kind] : null });
    update(search.key, { problem: null, ran: { person: search.person, group: search.group, scope: search.deep || search.kind === 'check' ? 'all' : 'direct' } }, true);
  };

  return (
    <ConsolePage wide crumbs={[...crumbs, { label: m.inspectTitle }]} crumbsLabel={crumbsLabel} back={{ href: `/u/${slot}/groups`, label: m.back }} title={m.inspectTitle} lede={m.inspect.lede} ledeLook="prose">
      <div className="groups-inspect">
        {searches.map((search, index) => {
          const n = index + 1;
          const last = index === searches.length - 1;
          return (
            <section key={search.key} className="groups-card groups-search" aria-labelledby={`groups-search-${search.key}`}>
              <div className="groups-search__head">
                <FlowIcon name="search" />
                <h2 id={`groups-search-${search.key}`} className="groups-search__title">
                  {m.inspect.search(n)}
                </h2>
                {search.kind ? (
                  <FlowButton variant="link" aria-label={m.inspect.changeLabel(n)} onPress={() => update(search.key, { kind: null })}>
                    {m.inspect.change}
                  </FlowButton>
                ) : null}
                {searches.length > 1 && !(last && !search.kind) ? (
                  <FlowButton variant="round" aria-label={m.inspect.remove(n)} onPress={() => remove(search.key)}>
                    <FlowIcon name="close" />
                  </FlowButton>
                ) : null}
              </div>
              {!search.kind ? (
                <ChoiceGroup label={m.inspect.kind} value="" onChange={(kind: string) => update(search.key, { kind: kind as Kind, person: kind === 'members' ? null : search.person, group: kind === 'groups' ? null : search.group })}>
                  <div className="groups-kinds">
                    {kinds.map((kind) => (
                      <Choice key={kind} value={kind} detail={m.inspect.kinds[kind][1]}>
                        {m.inspect.kinds[kind][0]}
                      </Choice>
                    ))}
                  </div>
                </ChoiceGroup>
              ) : (
                <>
                  <p className="groups-search__kind">{m.inspect.kinds[search.kind][0]}</p>
                  <div className="groups-search__row">
                    {search.kind !== 'members' ? <OnePicker session={session} tenantId={tenantId} kind="person" label={m.inspect.person} value={search.person} onChange={(person) => update(search.key, { person, problem: null })} /> : null}
                    {search.kind === 'check' ? <span className="groups-search__join">{m.inspect.isMemberOf}</span> : null}
                    {search.kind !== 'groups' ? <OnePicker session={session} tenantId={tenantId} kind="group" label={m.inspect.group} value={search.group} onChange={(group) => update(search.key, { group, problem: null })} /> : null}
                    {search.kind !== 'check' ? (
                      <span className="groups-search__scope">
                        <FlowChips label={m.inspect.scope} isLabelHidden value={search.deep ? 'deep' : 'direct'} onChange={(value) => update(search.key, { deep: value === 'deep' })} layout="segmented">
                          <FlowChip value="deep">{m.inspect.deep}</FlowChip>
                          <FlowChip value="direct">{m.inspect.direct}</FlowChip>
                        </FlowChips>
                      </span>
                    ) : null}
                  </div>
                  <div>
                    <FlowButton variant="primary" size="small" onPress={() => run(search)}>
                      {m.inspect.cta[search.kind]}
                    </FlowButton>
                  </div>
                  {search.problem ? <FlowNotice tone="danger">{search.problem}</FlowNotice> : null}
                  {search.ran ? <Result session={session} tenantId={tenantId} slot={slot} n={n} search={search} /> : null}
                </>
              )}
            </section>
          );
        })}
      </div>
    </ConsolePage>
  );
}
