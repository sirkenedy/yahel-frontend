import { keepPreviousData, useInfiniteQuery, useQueries } from '@tanstack/react-query';
import type { GuestListQuery, GuestMember } from '@yahel/api-client';
import { ConsolePage, ConsolePlaceholder, DataTable, FlowButton, FlowChip, FlowChips, FlowNotice, SearchField } from '@yahel/ui';
import type { ConsoleCrumb, DataTableColumn, DataTableSort } from '@yahel/ui';
import { useState } from 'react';
import { useStore } from 'zustand';
import type { AdminSession } from '../../shared/admin-session';
import { BulkActions } from './bulk-actions';
import type { BulkReport } from './bulk-actions';
import { GuestDownloadDialog } from './guest-download-dialog';
import { GuestInviteDialog } from './guest-invite-dialog';
import { bulkMessages as b, guestsMessages as m, personWords as w } from './messages';
import { nameOf, personOf, shortDayOf, statusFilters, whenOf } from './people';
import type { Person, StatusFilter } from './people';
import { guestsCountQuery, guestsQuery } from './queries';
import { useDebouncedValue } from './use-debounced-value';
import { PersonFace, PersonStatus } from './users-page';

export interface GuestsSearch {
  q: string;
  status: StatusFilter;
  sort: 'ascending' | 'descending';
}

export interface GuestsPageProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
  search: GuestsSearch;
  /** The search, the status and the sort are part of the address, so a view can be shared or bookmarked. */
  onSearch: (next: GuestsSearch) => void;
}

const SEARCH_PAUSE = 300;

interface GuestRow extends Person {
  member: GuestMember;
}

/** People from outside the organisation: the Users list without units, each guest with their guest ID and real email, invited and downloaded from here. */
export function GuestsPage({ session, tenantId, organisation, slot, crumbs, crumbsLabel, search, onSearch }: GuestsPageProps) {
  const me = useStore(session.store, (state) => state.profile);
  const [dialog, setDialog] = useState<'invite' | 'download' | null>(null);
  const [chosen, setChosen] = useState<ReadonlyMap<string, GuestRow>>(new Map());
  const [report, setReport] = useState<BulkReport | null>(null);
  const q = useDebouncedValue(search.q.trim(), SEARCH_PAUSE);
  const listQuery: GuestListQuery = { search: q || undefined, status: search.status === 'all' ? undefined : search.status, sort: 'name', order: search.sort === 'ascending' ? 'ASC' : 'DESC' };
  const list = useInfiniteQuery({ ...guestsQuery(session, tenantId, listQuery), placeholderData: keepPreviousData });
  const chips = useQueries({ queries: statusFilters.map((status) => guestsCountQuery(session, tenantId, status === 'all' ? {} : { status })) });
  const [everyone, , invited] = chips;

  const guests = (list.data?.pages ?? []).flatMap((page) => page.items).map((member) => personOf(member, me) as GuestRow);
  const shownTotal = list.data?.pages[0]?.meta.total ?? 0;
  const total = everyone?.data;
  const selected = [...chosen.keys()].map((id) => guests.find(({ member }) => member._id === id) ?? chosen.get(id)!);
  const choose = (ids: Set<string>) =>
    setChosen((before) => {
      const next = new Map<string, GuestRow>();
      for (const id of ids) {
        const guest = guests.find(({ member }) => member._id === id) ?? before.get(id);
        if (guest) next.set(id, guest);
      }
      return next;
    });
  const sort: DataTableSort = { columnId: 'guest', direction: search.sort, onChange: (next) => onSearch({ ...search, sort: next.direction }) };
  const invite = (
    <FlowButton variant="primary" size="small" icon="mail" onPress={() => setDialog('invite')}>
      {m.invite}
    </FlowButton>
  );

  const columns: DataTableColumn<GuestRow>[] = [
    {
      id: 'guest',
      header: m.columns.guest,
      sortable: true,
      cell: (guest) => (
        <span className="ws-console-person">
          <PersonFace person={guest} />
          <span className="ws-console-person__text">
            <span>{nameOf(guest)}</span>
            <span className="ws-console-person__sub">{guest.member.contactEmail}</span>
            {guest.member.guestAddress ? <span className="guests-id">{m.guestId(guest.member.guestAddress)}</span> : null}
          </span>
        </span>
      ),
    },
    { id: 'status', header: m.columns.status, cell: (guest) => <PersonStatus person={guest} />, width: '14%' },
    { id: 'last', header: m.columns.lastSignIn, cell: (guest) => whenOf(guest.member.lastSignInAt) ?? (guest.member.status === 'invited' ? m.notAccepted : w.notYet), secondary: true, width: '16%' },
    { id: 'added', header: m.columns.added, cell: (guest) => shortDayOf(guest.member.createdAt) ?? '', secondary: true, wideOnly: true, width: '12%' },
  ];

  const reset = (
    <FlowButton variant="link" onPress={() => onSearch({ q: '', status: 'all', sort: search.sort })}>
      {m.showAll}
    </FlowButton>
  );
  const empty =
    q || search.status !== 'all' ? (
      <ConsolePlaceholder icon={q ? 'search' : 'people'} align="center" title={q || search.status === 'all' ? m.noMatchTitle(q) : m.noneWithStatus(w.status[search.status])} action={reset}>
        {q ? m.noMatch : null}
      </ConsolePlaceholder>
    ) : (
      <ConsolePlaceholder icon="people" align="center" title={m.noneTitle} action={invite}>
        {m.noneBody(organisation)}
      </ConsolePlaceholder>
    );

  return (
    <ConsolePage
      wide
      crumbs={crumbs}
      crumbsLabel={crumbsLabel}
      title={m.title}
      lede={total !== undefined && invited?.data !== undefined ? m.sub(total, invited.data) : undefined}
      actions={
        <>
          <FlowButton variant="quiet" size="small" icon="download" onPress={() => setDialog('download')} isDisabled={!list.data}>
            {m.download}
          </FlowButton>
          {invite}
        </>
      }
    >
      {!list.data && list.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.refetch()}>{m.tryAgain}</FlowButton>}>
          {m.failed}
        </FlowNotice>
      ) : !list.data ? (
        <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />
      ) : (
        <div className="users-main">
          <div className="users-tools">
            <span className="users-tools__search">
              <SearchField label={m.search} placeholder={m.searchPlaceholder} value={search.q} onChange={(next) => onSearch({ ...search, q: next })} />
            </span>
            <FlowChips label={m.filter} isLabelHidden value={search.status} onChange={(status) => onSearch({ ...search, status })} layout="filter">
              {statusFilters.map((status, index) => (
                <FlowChip key={status} value={status} badge={chips[index]?.data === undefined ? undefined : String(chips[index].data)}>
                  {status === 'all' ? m.all : w.status[status]}
                </FlowChip>
              ))}
            </FlowChips>
          </div>
          {report ? (
            <FlowNotice
              tone="danger"
              title={b.partly(report.done, report.total)}
              actions={
                <FlowButton variant="quiet" size="small" onPress={() => setReport(null)}>
                  {b.dismiss}
                </FlowButton>
              }
            >
              <p>{m.bulk.notChanged(report.failed.length)}</p>
              <ul className="users-failed">
                {report.failed.map((one) => (
                  <li key={one.id}>{b.failedFor(one.name, one.reason)}</li>
                ))}
              </ul>
            </FlowNotice>
          ) : null}
          {selected.length ? (
            <BulkActions
              guests
              session={session}
              tenantId={tenantId}
              organisation={organisation}
              selected={selected}
              units={[]}
              onClear={() => setChosen(new Map())}
              onReport={setReport}
            />
          ) : null}
          <DataTable
            label={m.table}
            columns={columns}
            rows={guests}
            rowKey={(guest) => guest.member._id}
            rowHref={(guest) => `/u/${slot}/users/${guest.member._id}`}
            empty={empty}
            selection={{ selected: new Set(chosen.keys()), onChange: choose, allLabel: m.selectAll, rowLabel: (guest) => m.select(nameOf(guest)) }}
            sort={sort}
            footer={
              <>
                <span>{total === undefined || shownTotal === total ? m.shown(shownTotal) : m.shownOf(shownTotal, total)}</span>
                <span>{m.clickHint}</span>
              </>
            }
          />
          {chips.some((count) => count.isError) ? <p className="ws-console-note">{m.countsFailed}</p> : null}
          {list.isFetchNextPageError ? (
            <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.fetchNextPage()}>{m.tryAgain}</FlowButton>}>
              {m.moreFailed}
            </FlowNotice>
          ) : list.hasNextPage ? (
            <div className="users-more">
              <FlowButton variant="quiet" onPress={() => void list.fetchNextPage()} isPending={list.isFetchingNextPage} pendingLabel={m.loadingMore}>
                {m.showMore}
              </FlowButton>
            </div>
          ) : null}
        </div>
      )}
      {dialog === 'invite' ? <GuestInviteDialog session={session} tenantId={tenantId} organisation={organisation} slot={slot} onClose={() => setDialog(null)} /> : null}
      {dialog === 'download' ? <GuestDownloadDialog session={session} tenantId={tenantId} search={q} status={search.status} onClose={() => setDialog(null)} /> : null}
    </ConsolePage>
  );
}
