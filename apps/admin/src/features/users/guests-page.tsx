import { keepPreviousData, useInfiniteQuery, useQueries } from '@tanstack/react-query';
import type { GuestListQuery, GuestMember, WorkspaceMember } from '@yahel/api-client';
import { ConsolePage, ConsolePlaceholder, DataTable, FlowButton, FlowChip, FlowChips, FlowNotice, SearchField } from '@yahel/ui';
import type { ConsoleCrumb, DataTableColumn, DataTableSort } from '@yahel/ui';
import { useState } from 'react';
import { useStore } from 'zustand';
import type { AdminSession } from '../../shared/admin-session';
import { BulkActions } from './bulk-actions';
import type { BulkReport } from './bulk-actions';
import { GuestDownloadDialog } from './guest-download-dialog';
import { GuestInviteDialog } from './guest-invite-dialog';
import { MemberRowActions, MemberRowDialogs } from './member-row-actions';
import type { MemberRowAction } from './member-row-actions';
import { bulkMessages as b, guestsMessages as m, personWords as w, userMessages as u } from './messages';
import { nameOf, personOf, statusFilters, whenOf } from './people';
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

/** A guest as the list shows them: a person, with the guest list's own fields (`invitedBy` is the inviter, not an id). */
type GuestRow = Omit<Person, 'member'> & { member: GuestMember };

/** The guest as the shared people pieces (face, status, bulk actions) read a member. */
const asPerson = (guest: GuestRow): Person => ({ ...guest, member: { ...guest.member, invitedBy: guest.member.invitedBy?.memberId ?? null } });

/** Who invited a guest and from where, as board 16 writes it: "Ngozi Adeyemi · Chat space"; a former member is named so. */
const inviterOf = (member: GuestMember) => {
  const ref = member.invitedBy;
  const name = ref ? (ref.displayName ?? ref.email ?? u.formerMember) : null;
  const who = name && ref?.isFormerMember && name !== u.formerMember ? u.managerFormer(name) : name;
  const where = member.inviteSource ? m.source[member.inviteSource] : null;
  return who && where ? `${who} · ${where}` : (who ?? where ?? null);
};

/** The phone's line under the name, as board 16 writes it: "Invited by Ngozi Adeyemi in a Chat space". */
const invitedLineOf = (member: GuestMember) => {
  const ref = member.invitedBy;
  const name = ref ? (ref.displayName ?? ref.email ?? u.formerMember) : null;
  return m.invitedVia(name, member.inviteSource ? m.sourceIn[member.inviteSource] : null);
};

/** People from outside the organisation: the Users list without units, each guest with their guest ID and real email, invited and downloaded from here. */
export function GuestsPage({ session, tenantId, organisation, slot, crumbs, crumbsLabel, search, onSearch }: GuestsPageProps) {
  const me = useStore(session.store, (state) => state.profile);
  const [dialog, setDialog] = useState<'invite' | 'download' | null>(null);
  const [chosen, setChosen] = useState<ReadonlyMap<string, GuestRow>>(new Map());
  const [report, setReport] = useState<BulkReport | null>(null);
  const [target, setTarget] = useState<{ guest: GuestRow; action: MemberRowAction } | null>(null);
  const q = useDebouncedValue(search.q.trim(), SEARCH_PAUSE);
  const listQuery: GuestListQuery = { search: q || undefined, status: search.status === 'all' ? undefined : search.status, sort: 'name', order: search.sort === 'ascending' ? 'ASC' : 'DESC' };
  const list = useInfiniteQuery({ ...guestsQuery(session, tenantId, listQuery), placeholderData: keepPreviousData });
  const chips = useQueries({ queries: statusFilters.map((status) => guestsCountQuery(session, tenantId, status === 'all' ? {} : { status })) });
  const [everyone, , invited] = chips;

  const guests = (list.data?.pages ?? []).flatMap((page) => page.items).map((member): GuestRow => ({ ...personOf(member as unknown as WorkspaceMember, me), member }));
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
          <PersonFace person={asPerson(guest)} />
          <span className="ws-console-person__text">
            <span>{nameOf(asPerson(guest))}</span>
            <span className="ws-console-person__sub">{guest.member.contactEmail}</span>
            {guest.member.guestAddress ? <span className="guests-id">{m.guestId(guest.member.guestAddress)}</span> : null}
            {guest.member.invitedBy || guest.member.inviteSource ? <span className="ws-console-person__meta">{invitedLineOf(guest.member)}</span> : null}
          </span>
        </span>
      ),
    },
    {
      id: 'invitedBy',
      header: m.columns.invitedBy,
      cell: (guest) =>
        inviterOf(guest.member) ?? (
          <>
            <span aria-hidden="true">—</span>
            <span className="ws-console-hidden">{m.unknownInviter}</span>
          </>
        ),
      secondary: true,
      width: '22%',
    },
    { id: 'status', header: m.columns.status, cell: (guest) => <PersonStatus person={asPerson(guest)} />, width: '12%' },
    { id: 'last', header: m.columns.lastSignIn, cell: (guest) => whenOf(guest.member.lastSignInAt) ?? (guest.member.status === 'invited' ? m.notAccepted : w.notYet), secondary: true, wideOnly: true, width: '14%' },
    { id: 'actions', header: m.columns.actions, cell: (guest) => <MemberRowActions person={asPerson(guest)} everyone={list.hasNextPage ? undefined : guests.map(asPerson)} onAction={(action) => setTarget({ guest, action })} />, width: '10%' },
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
              selected={selected.map(asPerson)}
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
            selection={{ selected: new Set(chosen.keys()), onChange: choose, allLabel: m.selectAll, rowLabel: (guest) => m.select(nameOf(asPerson(guest))) }}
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
      {target ? (
        <MemberRowDialogs key={`${target.guest.member._id}-${target.action}`} session={session} tenantId={tenantId} slot={slot} organisation={organisation} person={asPerson(target.guest)} action={target.action} onClose={() => setTarget(null)} />
      ) : null}
      {dialog === 'download' ? <GuestDownloadDialog session={session} tenantId={tenantId} search={q} status={search.status} onClose={() => setDialog(null)} /> : null}
    </ConsolePage>
  );
}
