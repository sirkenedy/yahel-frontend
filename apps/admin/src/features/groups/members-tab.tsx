import { keepPreviousData, useInfiniteQuery, useMutation } from '@tanstack/react-query';
import type { GroupMember, GroupMemberListQuery, GroupRole, WorkspaceGroup } from '@yahel/api-client';
import { AccountFace, ConsoleIcon, ConsoleMenu, ConsolePlaceholder, FlowButton, FlowChip, FlowChips, FlowIcon, FlowNotice, SearchField, StatusTag } from '@yahel/ui';
import { useRef, useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { failureOf } from './feedback';
import { DeliveryDialog, RemoveMemberDialog } from './member-dialogs';
import { groupsMessages as m } from './messages';
import { groupMembersQuery, useRefreshGroups } from './queries';
import { useDebouncedValue } from './use-debounced-value';

export const memberFilters = ['all', 'owner', 'manager', 'member', 'external', 'group'] as const;
export type MemberFilter = (typeof memberFilters)[number];

const filterQuery: Record<MemberFilter, GroupMemberListQuery> = { all: {}, owner: { role: 'owner' }, manager: { role: 'manager' }, member: { role: 'member' }, external: { isExternal: true }, group: { kind: 'group' } };
const countKey = { all: 'all', owner: 'owners', manager: 'managers', member: 'members', external: 'external', group: 'groups' } as const;

/** The roles a member can be given: a guest can't be an owner, and an outside address or a group is always a member. */
const rolesOf = (member: GroupMember): readonly GroupRole[] => (member.kind !== 'user' ? ['member'] : member.isExternal ? ['member', 'manager'] : ['member', 'manager', 'owner']);

interface MembersTabProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  group: WorkspaceGroup;
  filter: MemberFilter;
  onFilter: (filter: MemberFilter) => void;
}

/** A group's own members: search, filters with counts, each one's role, email delivery and removal. */
export function MembersTab({ session, tenantId, organisation, slot, group, filter, onFilter }: MembersTabProps) {
  const [q, setQ] = useState('');
  const [dialog, setDialog] = useState<{ kind: 'delivery' | 'remove'; member: GroupMember } | null>(null);
  const [roleShown, setRoleShown] = useState<ReadonlyMap<string, GroupRole>>(new Map());
  const search = useDebouncedValue(q.trim(), 300);
  const refresh = useRefreshGroups(tenantId);
  const list = useInfiniteQuery({ ...groupMembersQuery(session, tenantId, group._id, { ...filterQuery[filter], search: search || undefined }), placeholderData: keepPreviousData });
  const members = (list.data?.pages ?? []).flatMap((page) => page.items);
  const counts = list.data?.pages[0]?.meta.counts;
  const shownTotal = list.data?.pages[0]?.meta.total ?? members.length;
  const filters = memberFilters.filter((one) => one !== 'group' || (counts?.groups ?? 0) > 0 || filter === 'group');

  // The role changes on screen at once and goes back, with a message, if the server refuses it. One save at a time.
  const saving = useRef(false);
  const role = useMutation({
    mutationFn: ({ member, next }: { member: GroupMember; next: GroupRole }) => session.admin.tenants.groups.members.update(group._id, member.subject, { role: next }),
    onMutate: ({ member, next }) => setRoleShown((before) => new Map(before).set(member.subject, next)),
    onSuccess: async (saved, { member, next }) => {
      const name = member.name || member.email || m.members.formerName;
      notify(saved.role !== next ? m.members.guestAsManager(name) : m.members.roleChanged(name, saved.role, group.name), saved.role !== next ? 'info' : 'success');
      await refresh();
    },
    onError: (error) => notify(failureOf(error), 'danger'),
    onSettled: (_data, _error, { member }) => {
      saving.current = false;
      setRoleShown((before) => {
        const next = new Map(before);
        next.delete(member.subject);
        return next;
      });
    },
  });
  const changeRole = (member: GroupMember, next: GroupRole, current: GroupRole) => {
    if (saving.current || next === current) return;
    saving.current = true;
    role.mutate({ member, next });
  };

  if (!list.data)
    return list.isError ? (
      <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.refetch()}>{m.tryAgain}</FlowButton>}>
        {m.members.failed}
      </FlowNotice>
    ) : (
      <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />
    );

  return (
    <div className="groups-members">
      <div className="groups-tools">
        <span className="groups-tools__search">
          <SearchField label={m.members.search} placeholder={m.members.searchPlaceholder} value={q} onChange={setQ} />
        </span>
        <FlowChips label={m.members.filter} isLabelHidden value={filter} onChange={onFilter} layout="filter">
          {filters.map((one) => (
            <FlowChip key={one} value={one} badge={counts ? String(counts[countKey[one]]) : undefined}>
              {m.members.filters[one]}
            </FlowChip>
          ))}
        </FlowChips>
      </div>
      {members.length ? (
        <ul className="groups-member-list" aria-label={m.members.table}>
          {members.map((member) => {
            const name = member.isFormerMember && !member.name ? m.members.formerName : member.name || member.email || m.members.formerName;
            const current = roleShown.get(member.subject) ?? member.role;
            const choices = rolesOf(member);
            return (
              <li key={member.subject} className="groups-member">
                {member.kind === 'group' ? (
                  <span className="groups-tile" aria-hidden="true">
                    <FlowIcon name="people-outline" />
                  </span>
                ) : (
                  <AccountFace name={name} email={member.email ?? ''} toneKey={member.subject} />
                )}
                <span className="groups-member__text">
                  <span className="groups-member__name">
                    {member.kind === 'user' && member.memberId && !member.isFormerMember ? <a href={`/u/${slot}/users/${member.memberId}`}>{name}</a> : <span>{name}</span>}
                    {member.kind === 'group' ? <StatusTag>{m.members.groupTag}</StatusTag> : null}
                    {member.isExternal ? <StatusTag>{m.members.externalTag}</StatusTag> : null}
                    {member.isFormerMember ? <StatusTag>{m.members.formerTag}</StatusTag> : null}
                    {member.delivery !== 'each' ? (
                      <StatusTag icon="envelope" tone={member.delivery === 'none' ? 'warning' : 'neutral'}>
                        {m.members.delivery[member.delivery]}
                      </StatusTag>
                    ) : null}
                  </span>
                  <span className="groups-member__sub">{member.kind === 'external' ? m.members.outside(organisation) : member.kind === 'group' ? `${member.email ?? ''} · ${m.members.throughGroup}` : member.email}</span>
                </span>
                <span className="groups-member__actions">
                  {choices.length > 1 ? (
                    <ConsoleMenu
                      label={m.members.role[current]}
                      accessibleName={`${m.members.roleOf(name)}: ${m.members.role[current]}`}
                      items={choices.map((one) => ({ id: one, label: m.members.role[one] }))}
                      selectedId={current}
                      onAction={(next) => changeRole(member, next as GroupRole, current)}
                      isPending={role.isPending}
                    />
                  ) : (
                    <span className="groups-member__role">{m.members.role[current]}</span>
                  )}
                  {member.kind === 'group' ? (
                    <span className="groups-member__spacer" />
                  ) : (
                    <FlowButton variant="round" aria-label={m.members.deliveryFor(name)} onPress={() => setDialog({ kind: 'delivery', member })}>
                      <ConsoleIcon name="envelope" />
                    </FlowButton>
                  )}
                  <FlowButton variant="round" aria-label={m.members.remove(name)} onPress={() => setDialog({ kind: 'remove', member })}>
                    <FlowIcon name="close" />
                  </FlowButton>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="groups-card">
          <ConsolePlaceholder
            icon={search ? 'search' : 'people-outline'}
            align="center"
            title={search ? m.members.noMatchTitle(search) : filter !== 'all' ? m.members.noneInFilter : m.members.noneTitle}
            action={
              search || filter !== 'all' ? (
                <FlowButton
                  variant="link"
                  onPress={() => {
                    setQ('');
                    onFilter('all');
                  }}
                >
                  {m.members.showAll}
                </FlowButton>
              ) : undefined
            }
          >
            {!search && filter === 'all' ? m.members.none : null}
          </ConsolePlaceholder>
        </div>
      )}
      {members.length ? <p className="groups-foot">{shownTotal === members.length ? m.members.shown(members.length) : m.members.shownOf(members.length, shownTotal)}</p> : null}
      {list.isFetchNextPageError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.fetchNextPage()}>{m.tryAgain}</FlowButton>}>
          {m.members.moreFailed}
        </FlowNotice>
      ) : list.hasNextPage ? (
        <div className="groups-more">
          <FlowButton variant="quiet" onPress={() => void list.fetchNextPage()} isPending={list.isFetchingNextPage} pendingLabel={m.members.loadingMore}>
            {m.members.showMore}
          </FlowButton>
        </div>
      ) : null}
      {dialog?.kind === 'delivery' ? <DeliveryDialog session={session} tenantId={tenantId} group={group} member={dialog.member} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'remove' ? <RemoveMemberDialog session={session} tenantId={tenantId} group={group} member={dialog.member} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}
