import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { GroupRole, WorkspaceGroup } from '@yahel/api-client';
import { ConsoleCard, ConsolePanel, FlowButton, FlowCheckbox, FlowNotice, SearchField } from '@yahel/ui';
import { useState } from 'react';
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
  const mine = useQuery(personGroupsQuery(session, tenantId, memberId));
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query.trim(), SEARCH_PAUSE);
  const list = useInfiniteQuery(groupsQuery(session, tenantId, search));
  const [picked, setPicked] = useState<Chosen | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const direct: Chosen = new Map((mine.data ?? []).flatMap((one) => (one.how === 'direct' ? [[one.group._id, { role: one.role, name: one.group.name }] as const] : [])));
  const through = new Map((mine.data ?? []).flatMap((one) => (one.how === 'direct' ? [] : [[one.group._id, one.how.via.name] as const])));
  const chosen = picked ?? direct;
  const changed = chosen.size !== direct.size || [...chosen.keys()].some((id) => !direct.has(id));
  const tooMany = chosen.size > MOST_GROUPS;
  const rows = list.data?.pages.flatMap((page) => page.items) ?? [];

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['users', tenantId] }, { cancelRefetch: false });
    // The Groups pages' reads live under their own key; their member counts change too.
    void queryClient.invalidateQueries({ queryKey: ['groups', tenantId] }, { cancelRefetch: false });
  };
  const save = useMutation({
    mutationFn: () => session.admin.tenants.members.setGroups(memberId, [...chosen].map(([groupId, { role }]) => ({ groupId, role }))),
    onSuccess: () => {
      notify(g.saved(Name, chosen.size));
      refresh();
      onClose();
    },
    onError: (error) => {
      setNotice(groupsFailureOf(error, Name, new Map([...direct, ...chosen])));
      // A refusal means what is on screen is out of date somewhere; what was ticked stays, to adjust and save again.
      if (isApiError(error) && (error.status === 404 || error.status === 409 || error.status === 422)) refresh();
    },
  });

  const toggle = (group: WorkspaceGroup, on: boolean) => {
    const next = new Map(chosen);
    if (on) next.set(group._id, direct.get(group._id) ?? { role: 'member', name: group.name });
    else next.delete(group._id);
    setPicked(next);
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
          <FlowButton variant="primary" onPress={() => save.mutate()} isDisabled={!mine.data || !changed || tooMany || save.isPending} isPending={save.isPending} pendingLabel={a.working}>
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
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void (mine.isError ? mine.refetch() : list.refetch())}>{u.tryAgain}</FlowButton>}>
          {g.failed}
        </FlowNotice>
      ) : rows.length === 0 ? (
        <p className="ws-console-muted">{search ? g.noMatch : g.none}</p>
      ) : (
        <>
          {rows.map((group) => {
            const via = through.has(group._id) && !direct.has(group._id);
            const bar = isGuest && !via && !direct.has(group._id) ? guestBarOf(group) : null;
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
