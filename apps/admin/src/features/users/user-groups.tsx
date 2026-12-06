import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { GroupRole, PersonGroup, WorkspaceGroup } from '@yahel/api-client';
import { ConsoleCard, ConsolePanel, FlowButton, FlowCheckbox, FlowNotice, SearchField } from '@yahel/ui';
import { useRef, useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { actionMessages as a, userMessages as u } from './messages';
import { groupsQuery, personGroupsQuery } from './queries';
import { useDebouncedValue } from './use-debounced-value';
import { failureOf } from './user-actions';

const g = a.groups;
/** The most direct groups one save may hold (backend `GROUP_MEMBERS_MAX_BATCH`). */
const MOST_GROUPS = 200;
const SEARCH_PAUSE = 300;

interface PersonContext {
  session: AdminSession;
  tenantId: string;
  memberId: string;
}

type Chosen = ReadonlyMap<string, { role: GroupRole; name: string }>;

const namesOf = (ids: unknown, known: Chosen | ReadonlyMap<string, { name: string }>) => {
  const names = Array.isArray(ids) ? ids.flatMap((id) => known.get(String(id))?.name ?? []) : [];
  return names.length ? new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(names) : null;
};

/** What a refused save means, in plain words, naming the groups the server names when they are known here. */
export function groupsFailureOf(error: unknown, name: string, known: ReadonlyMap<string, { name: string }>) {
  if (!isApiError(error)) return failureOf(error);
  const { details } = error;
  if (error.code === 'VALIDATION_ERROR' && details['unknownGroupIds']) return g.unknown(namesOf(details['unknownGroupIds'], known));
  if (error.code === 'VALIDATION_ERROR' && details['refusedGroupIds']) return g.refused(name, namesOf(details['refusedGroupIds'], known));
  if (error.code === 'GROUP_LAST_OWNER') return g.lastOwner(name, namesOf(details['groupIds'], known));
  if (error.code === 'GROUP_SECURITY_BLOCKED') return g.securityBlocked;
  if (error.status === 404) return a.failed.gone;
  return failureOf(error);
}

/** Why a guest can't be added to a group, matching the server's rule; null when they can. */
const guestBarOf = (group: WorkspaceGroup) => (group.labels.includes('security') ? g.guestSecurity : !group.allowExternalMembers ? g.guestOutside : null);

/** The person's groups on their Overview: each with its address and role, and the group a nested membership comes through. */
export function GroupsCard({ session, tenantId, memberId, onManage }: PersonContext & { onManage: () => void }) {
  const groups = useQuery(personGroupsQuery(session, tenantId, memberId));
  return (
    <ConsoleCard
      title={u.groups}
      subtitle={groups.data ? u.groupLine(groups.data.length) : undefined}
      icon="people-outline"
      action={
        <FlowButton variant="link" onPress={onManage}>
          {u.manage}
        </FlowButton>
      }
    >
      {groups.isPending ? (
        <div role="status" aria-label={u.groups} className="ws-skeleton console__placeholder" />
      ) : groups.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void groups.refetch()}>{u.tryAgain}</FlowButton>}>
          {u.groupsFailed}
        </FlowNotice>
      ) : groups.data.length === 0 ? (
        <span className="user-empty">{u.noGroups}</span>
      ) : (
        <ul className="user-addresses">
          {groups.data.map((one) => (
            <li key={one.group._id}>
              <span className="ws-console-person__text user-group">
                <span>{one.group.name}</span>
                <span className="ws-console-person__sub">{one.how === 'direct' ? one.group.email : `${one.group.email} · ${u.through(one.how.via.name)}`}</span>
              </span>
              <span className="user-pill">{u.groupRole[one.role]}</span>
            </li>
          ))}
        </ul>
      )}
    </ConsoleCard>
  );
}

interface GroupsPanelProps extends PersonContext {
  onClose: () => void;
  /** Their first name, as the title has it, and as a sentence starts with it. */
  name: string;
  Name: string;
  isGuest: boolean;
}

/**
 * The organisation's groups with the person's direct ones ticked. Save sends the whole set of direct groups in one
 * request, so it all applies or none of it does. New groups are joined as Member; groups they were in keep their role.
 */
export function GroupsPanel({ session, tenantId, memberId, onClose, name, Name, isGuest }: GroupsPanelProps) {
  const queryClient = useQueryClient();
  // Read afresh on opening, so the ticks start from what the server has now and not from the card's earlier read.
  const mine = useQuery({ ...personGroupsQuery(session, tenantId, memberId), refetchOnMount: 'always' });
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query.trim(), SEARCH_PAUSE);
  const list = useInfiniteQuery(groupsQuery(session, tenantId, search));
  // Only this admin's ticks and unticks; they are applied to the server's set as it is when Save is pressed.
  const [added, setAdded] = useState<ReadonlyMap<string, string>>(new Map());
  const [dropped, setDropped] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const sending = useRef(false);

  const directOf = (groups: readonly PersonGroup[]): Chosen => new Map(groups.flatMap((one) => (one.how === 'direct' ? [[one.group._id, { role: one.role, name: one.group.name }] as const] : [])));
  const apply = (base: Chosen): Chosen => new Map([...[...base].filter(([id]) => !dropped.has(id)), ...[...added].filter(([id]) => !base.has(id)).map(([id, groupName]) => [id, { role: 'member' as const, name: groupName }] as const)]);
  const direct = directOf(mine.data ?? []);
  const through = new Map((mine.data ?? []).flatMap((one) => (one.how === 'direct' ? [] : [[one.group._id, one.how.via.name] as const])));
  const chosen = apply(direct);
  const changed = chosen.size !== direct.size || [...chosen.keys()].some((id) => !direct.has(id));
  const tooMany = chosen.size > MOST_GROUPS;
  const rows = list.data?.pages.flatMap((page) => page.items) ?? [];

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['users', tenantId] }, { cancelRefetch: false });
    // The Groups pages' reads live under their own key; their member counts change too.
    void queryClient.invalidateQueries({ queryKey: ['groups', tenantId] }, { cancelRefetch: false });
  };
  const forget = (ids: unknown) => {
    if (!Array.isArray(ids)) return;
    setAdded((now) => new Map([...now].filter(([id]) => !ids.includes(id))));
  };
  const save = useMutation({
    mutationFn: async () => {
      const fresh = apply(directOf(await queryClient.fetchQuery({ ...personGroupsQuery(session, tenantId, memberId), staleTime: 0 })));
      await session.admin.tenants.members.setGroups(memberId, [...fresh].map(([groupId, { role }]) => ({ groupId, role })));
      return fresh.size;
    },
    onSuccess: (count) => {
      notify(g.saved(Name, count));
      refresh();
      onClose();
    },
    onError: (error) => {
      setNotice(groupsFailureOf(error, Name, new Map([...direct, ...chosen])));
      // Groups the server named as gone or closed to guests are unticked, so the rest can be saved again.
      if (isApiError(error)) forget(error.details['unknownGroupIds'] ?? error.details['refusedGroupIds']);
      if (isApiError(error) && (error.status === 404 || error.status === 409 || error.status === 422)) refresh();
    },
    onSettled: () => {
      sending.current = false;
    },
  });
  const send = () => {
    // A second press can land before the button re-renders as busy.
    if (sending.current) return;
    sending.current = true;
    save.mutate();
  };

  const toggle = (group: WorkspaceGroup, on: boolean) => {
    const id = group._id;
    setAdded((now) => new Map([...now].filter(([one]) => one !== id).concat(on && !direct.has(id) ? [[id, group.name]] : [])));
    setDropped((now) => new Set([...now].filter((one) => one !== id).concat(!on && direct.has(id) ? [id] : [])));
    setNotice(null);
  };

  return (
    <ConsolePanel
      isOpen
      onOpenChange={(open) => (open || save.isPending ? undefined : onClose())}
      title={g.title(name)}
      lede={g.lede}
      closeLabel={a.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={save.isPending}>
            {a.cancel}
          </FlowButton>
          <FlowButton variant="primary" onPress={send} isDisabled={!mine.data || mine.isFetching || !changed || tooMany || save.isPending} isPending={save.isPending} pendingLabel={a.working}>
            {g.save(chosen.size)}
          </FlowButton>
        </>
      }
    >
      {notice ? <FlowNotice tone="danger">{notice}</FlowNotice> : null}
      {tooMany ? <FlowNotice tone="warning">{g.tooMany}</FlowNotice> : null}
      {through.size ? <FlowNotice tone="info">{g.throughNote(name)}</FlowNotice> : null}
      <SearchField label={g.search} placeholder={g.search} value={query} onChange={setQuery} />
      {mine.isPending || list.isPending ? (
        <div role="status" aria-label={u.groups} className="ws-skeleton console__placeholder" />
      ) : mine.isError || list.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void Promise.all([mine.isError ? mine.refetch() : null, list.isError ? list.refetch() : null])}>{u.tryAgain}</FlowButton>}>
          {g.failed}
        </FlowNotice>
      ) : rows.length === 0 ? (
        <p className="ws-console-muted">{search ? g.noMatch : g.none}</p>
      ) : (
        <>
          {rows.map((group) => {
            const via = through.has(group._id) && !direct.has(group._id);
            const bar = isGuest && !via && !chosen.has(group._id) ? guestBarOf(group) : null;
            const about = via ? u.through(through.get(group._id) ?? null) : (bar ?? g.members(group.memberCount));
            return (
              <FlowCheckbox key={group._id} isSelected={via || chosen.has(group._id)} isDisabled={via || !!bar || save.isPending} onChange={(on) => toggle(group, on)}>
                <span className="ws-console-person__text user-group">
                  <span>{group.name}</span>
                  <span className="ws-console-person__sub">{`${group.email} · ${about}`}</span>
                </span>
              </FlowCheckbox>
            );
          })}
          {list.hasNextPage ? (
            <FlowButton variant="quiet" onPress={() => void list.fetchNextPage()} isPending={list.isFetchingNextPage} pendingLabel={g.loadingMore}>
              {g.more}
            </FlowButton>
          ) : null}
        </>
      )}
    </ConsolePanel>
  );
}
