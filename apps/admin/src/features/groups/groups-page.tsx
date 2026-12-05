import { keepPreviousData, useInfiniteQuery, useQueries } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { GroupListQuery, WorkspaceGroup } from '@yahel/api-client';
import { ConsoleBanner, ConsoleMenu, ConsolePage, ConsolePlaceholder, DataTable, FlowButton, FlowChip, FlowChips, FlowLink, FlowNotice, SearchField, StatusTag } from '@yahel/ui';
import type { DataTableColumn } from '@yahel/ui';
import { useState } from 'react';
import { DeleteDialog, RenameDialog } from './group-dialogs';
import { isSecurity } from './group-facts';
import { GroupTile } from './group-tile';
import { groupsMessages as m } from './messages';
import type { GroupsPageProps } from './page-props';
import { groupsCountQuery, groupsListQuery } from './queries';
import { useDebouncedValue } from './use-debounced-value';
import './groups.css';

export const groupFilters = ['all', 'security', 'external'] as const;
export type GroupFilter = (typeof groupFilters)[number];

export interface GroupsSearch {
  q: string;
  filter: GroupFilter;
  /** The group just created, tagged New. */
  fresh?: string;
}

const filterQuery: Record<GroupFilter, GroupListQuery> = { all: {}, security: { labels: ['security'] }, external: { hasExternal: true } };

/** How long typing has to pause before the server is asked. */
const SEARCH_PAUSE = 300;

/** Directory › Groups: every group in the organisation, searched and filtered on the server, each with its actions. */
export function GroupsPage({ session, tenantId, slot, crumbs, crumbsLabel, search, onSearch }: GroupsPageProps & { search: GroupsSearch; onSearch: (next: GroupsSearch) => void }) {
  const navigate = useNavigate();
  const [explainer, setExplainer] = useState(true);
  const [dialog, setDialog] = useState<{ kind: 'rename' | 'delete'; group: WorkspaceGroup } | null>(null);
  const q = useDebouncedValue(search.q.trim(), SEARCH_PAUSE);
  const list = useInfiniteQuery({ ...groupsListQuery(session, tenantId, { ...filterQuery[search.filter], search: q || undefined }), placeholderData: keepPreviousData });
  const counts = useQueries({ queries: groupFilters.map((filter) => groupsCountQuery(session, tenantId, filterQuery[filter])) });
  const [total, security] = counts.map((count) => count.data);
  const groups = (list.data?.pages ?? []).flatMap((page) => page.items);
  const open = (group: WorkspaceGroup, tab?: 'members' | 'access', extra: { dialog?: 'add'; edit?: true } = {}) =>
    void navigate({ to: '/u/$slot/groups/$groupId', params: { slot, groupId: group._id }, search: { tab, ...extra } });

  const columns: DataTableColumn<WorkspaceGroup>[] = [
    {
      id: 'group',
      header: m.list.columns.group,
      cell: (group) => (
        <span className="groups-name">
          <GroupTile />
          <span className="groups-name__text">
            <span className="groups-name__title">
              {group.name}
              {group._id === search.fresh ? <StatusTag tone="info">{m.list.newTag}</StatusTag> : null}
            </span>
            <span className="groups-name__sub">{group.email}</span>
          </span>
        </span>
      ),
    },
    { id: 'members', header: m.list.columns.members, width: '12%', cell: (group) => m.list.members(group.memberCount) },
    { id: 'access', header: m.list.columns.access, width: '15%', secondary: true, cell: (group) => m.type[group.accessType] },
    {
      id: 'labels',
      header: m.list.columns.labels,
      width: '16%',
      secondary: true,
      cell: (group) => (
        <span className="groups-tags">
          {isSecurity(group) ? (
            <StatusTag tone="info" icon="shield-outline">
              {m.labels.security}
            </StatusTag>
          ) : null}
          {group.externalCount > 0 ? <StatusTag>{m.list.externalTag(group.externalCount)}</StatusTag> : null}
        </span>
      ),
    },
    {
      id: 'actions',
      header: m.list.columns.actions,
      width: '6%',
      cell: (group) => (
        <span className="groups-rowmenu">
          <ConsoleMenu
            look="row"
            label={m.list.actions(group.name)}
            items={[
              { id: 'add', label: m.list.menu.add, icon: 'person-add' },
              { id: 'manage', label: m.list.menu.manage, icon: 'people-outline' },
              { id: 'access', label: m.list.menu.access, icon: 'lock' },
              { id: 'rename', label: m.list.menu.rename, icon: 'pencil' },
              { id: 'delete', label: m.list.menu.delete, icon: 'trash' },
            ]}
            onAction={(id) => {
              if (id === 'add') open(group, 'members', { dialog: 'add' });
              else if (id === 'manage') open(group, 'members');
              else if (id === 'access') open(group, 'access', { edit: true });
              else setDialog({ kind: id === 'rename' ? 'rename' : 'delete', group });
            }}
          />
        </span>
      ),
    },
  ];

  const reset = (
    <FlowButton variant="link" onPress={() => onSearch({ q: '', filter: 'all' })}>
      {m.list.showAll}
    </FlowButton>
  );
  const empty = q ? (
    <ConsolePlaceholder icon="search" align="center" title={m.list.noMatchTitle(q)} action={reset}>
      {m.list.noMatch}
    </ConsolePlaceholder>
  ) : search.filter !== 'all' ? (
    <ConsolePlaceholder icon="people-outline" align="center" title={m.list.noneTitle} action={reset}>
      {null}
    </ConsolePlaceholder>
  ) : (
    <ConsolePlaceholder
      icon="people-outline"
      align="center"
      title={m.list.noneYetTitle}
      action={
        <FlowLink variant="primary" icon="plus" href={`/u/${slot}/groups/create`}>
          {m.list.create}
        </FlowLink>
      }
    >
      {m.list.noneYet}
    </ConsolePlaceholder>
  );

  return (
    <ConsolePage
      wide
      crumbs={crumbs}
      crumbsLabel={crumbsLabel}
      title={m.title}
      lede={total === undefined ? undefined : m.list.count(total, security)}
      actions={
        <>
          <FlowLink variant="quiet" size="small" icon="inspect" href={`/u/${slot}/groups/inspect`}>
            {m.list.inspect}
          </FlowLink>
          <FlowLink variant="primary" icon="plus" href={`/u/${slot}/groups/create`}>
            {m.list.create}
          </FlowLink>
        </>
      }
    >
      {explainer ? (
        <ConsoleBanner
          icon="people-outline"
          title={m.list.explainerTitle}
          action={
            <FlowButton variant="round" icon="close" aria-label={m.list.hideExplainer} onPress={() => setExplainer(false)}>
              {null}
            </FlowButton>
          }
        >
          {m.list.explainer}
        </ConsoleBanner>
      ) : null}
      {!list.data && list.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.refetch()}>{m.tryAgain}</FlowButton>}>
          {m.failedLoad}
        </FlowNotice>
      ) : !list.data ? (
        <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />
      ) : (
        <>
          <div className="groups-tools">
            <span className="groups-tools__search">
              <SearchField label={m.list.search} placeholder={m.list.searchPlaceholder} value={search.q} onChange={(next) => onSearch({ ...search, q: next })} />
            </span>
            <FlowChips label={m.list.filter} isLabelHidden value={search.filter} onChange={(filter) => onSearch({ ...search, filter })} layout="filter">
              {groupFilters.map((filter, index) => (
                <FlowChip key={filter} value={filter} badge={counts[index]?.data === undefined ? undefined : String(counts[index].data)}>
                  {m.list[filter]}
                </FlowChip>
              ))}
            </FlowChips>
          </div>
          <div className="groups-list">
          <DataTable
            label={m.list.table}
            columns={columns}
            rows={groups}
            rowKey={(group) => group._id}
            rowHref={(group) => `/u/${slot}/groups/${group._id}`}
            empty={empty}
          />
          </div>
          {counts.some((count) => count.isError) ? <p className="ws-console-note">{m.list.countsFailed}</p> : null}
          {list.isFetchNextPageError ? (
            <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.fetchNextPage()}>{m.tryAgain}</FlowButton>}>
              {m.list.moreFailed}
            </FlowNotice>
          ) : list.hasNextPage ? (
            <div className="groups-more">
              <FlowButton variant="quiet" onPress={() => void list.fetchNextPage()} isPending={list.isFetchingNextPage} pendingLabel={m.list.loadingMore}>
                {m.list.showMore}
              </FlowButton>
            </div>
          ) : null}
        </>
      )}
      {dialog?.kind === 'rename' ? <RenameDialog session={session} tenantId={tenantId} group={dialog.group} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'delete' ? <DeleteDialog session={session} tenantId={tenantId} group={dialog.group} onClose={() => setDialog(null)} /> : null}
    </ConsolePage>
  );
}
