import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { WorkspaceGroup } from '@yahel/api-client';
import { ConsoleMenu } from '@yahel/ui';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { guestsMessages } from './messages';
import type { Person } from './people';
import { groupChoicesQuery } from './queries';

const m = guestsMessages.bulk;

/** Guests join only groups that take outside members and aren't security groups. */
const takesGuests = (group: WorkspaceGroup) => group.allowExternalMembers && !group.labels.includes('security');

export interface AddToGroupMenuProps {
  session: AdminSession;
  tenantId: string;
  people: readonly Person[];
  /** Offer only the groups guests can join. */
  guestsOnly?: boolean;
  isDisabled?: boolean;
  onDone: () => void;
  /** How the people added are counted: guests by default, or people on the Users list. */
  counted?: { added: (count: number, group: string) => string; notAdded: (count: number, group: string) => string };
}

/** Adds everyone selected to one group, by their addresses, in one request; the server answers who was added and who it refused. */
export function AddToGroupMenu({ session, tenantId, people, guestsOnly = false, isDisabled, onDone, counted = m }: AddToGroupMenuProps) {
  const queryClient = useQueryClient();
  const groups = useQuery(groupChoicesQuery(session, tenantId));
  const choices = (groups.data?.items ?? []).filter((group) => !guestsOnly || takesGuests(group));
  const add = useMutation({
    mutationFn: (group: WorkspaceGroup) => session.admin.tenants.groups.members.add(group._id, people.flatMap(({ member }) => (member.person?.email ? [{ email: member.person.email }] : []))),
    onSuccess: async (result, group) => {
      const words = [result.added.length ? counted.added(result.added.length, group.name) : !result.skipped.length ? m.alreadyIn(group.name) : null, result.skipped.length ? counted.notAdded(result.skipped.length, group.name) : null].filter((line): line is string => !!line);
      notify(words.join(' '), result.skipped.length ? 'info' : 'success');
      onDone();
      await queryClient.invalidateQueries({ queryKey: ['users', tenantId] }, { cancelRefetch: false });
    },
    onError: () => notify(m.addFailed, 'danger'),
  });
  return (
    <ConsoleMenu
      look="bulk"
      icon="people-outline"
      label={m.addToGroup}
      heading={groups.isPending ? m.loadingGroups : groups.isError ? m.groupsFailed : choices.length ? m.addTo : guestsOnly ? m.noGroups : m.noGroupsAtAll}
      sheet
      items={choices.map((group) => ({ id: group._id, label: group.name, icon: 'people-outline' as const }))}
      isDisabled={isDisabled || add.isPending}
      isPending={add.isPending}
      onAction={(id) => {
        const group = choices.find((one) => one._id === id);
        if (group) add.mutate(group);
      }}
    />
  );
}
