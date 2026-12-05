import { useMutation, useQuery } from '@tanstack/react-query';
import type { GroupDelivery, GroupMember, GroupMemberInput, GroupMembersAdded, GroupRole, WorkspaceGroup } from '@yahel/api-client';
import { Choice, ChoiceGroup, ConsoleDialog, FlowButton, FlowChip, FlowChips, FlowIcon, FlowNotice, PeoplePicker, StatusTag } from '@yahel/ui';
import type { PeoplePickerOption } from '@yahel/ui';
import { useRef, useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { failureOf } from './feedback';
import { isSecurity } from './group-facts';
import { groupsMessages as m } from './messages';
import { membersFile, readMembersFile, saveFile } from './members-file';
import { groupSearchQuery, peopleSearchQuery, useRefreshGroups } from './queries';
import { useDebouncedValue } from './use-debounced-value';

interface MemberDialogProps {
  session: AdminSession;
  tenantId: string;
  group: WorkspaceGroup;
  onClose: () => void;
}

const roles: readonly GroupRole[] = ['member', 'manager', 'owner'];
const deliveries: readonly GroupDelivery[] = ['each', 'digest', 'none'];
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
export const firstNameOf = (member: Pick<GroupMember, 'name' | 'email'>) => member.name?.split(' ')[0] || member.email || m.members.formerName;
const closeUnless = (busy: boolean, onClose: () => void) => (open: boolean) => (open || busy ? undefined : onClose());

/** What an add answered, said once: everyone added, some refused, or nothing to add. */
function sayAdded(result: GroupMembersAdded, group: WorkspaceGroup) {
  if (!result.added.length) notify(result.skipped.length ? m.add.partly(0, result.skipped.length, group.name) : m.add.nothing, result.skipped.length ? 'danger' : 'info');
  else if (result.skipped.length) notify(m.add.partly(result.added.length, result.skipped.length, group.name), 'danger');
  else notify(m.add.added(result.added.length, group.name));
}

/** Adding people, groups or outside addresses, all with one role. New members get every email; each changes that from Yahel Mail. */
export function AddMembersDialog({ session, tenantId, group, organisation, onClose }: MemberDialogProps & { organisation: string }) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<PeoplePickerOption[]>([]);
  const [role, setRole] = useState<GroupRole>('member');
  const [problem, setProblem] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<GroupMembersAdded['skipped']>([]);
  const refresh = useRefreshGroups(tenantId);
  const outsideAllowed = group.allowExternalMembers && !isSecurity(group);
  const search = useDebouncedValue(query.trim(), 250);
  // With nothing typed, the first people by name are offered, as the board shows them.
  const people = useQuery({ ...peopleSearchQuery(session, tenantId, search, outsideAllowed ? {} : { type: 'internal' }), enabled: true });
  const groups = useQuery(groupSearchQuery(session, tenantId, search));
  const options: PeoplePickerOption[] = [
    ...(people.data?.items ?? [])
      .filter((one) => one.status !== 'suspended' && one.person?.email)
      .map((one) => ({ id: one.person!.email!.toLowerCase(), name: one.person?.displayName || one.person!.email!, detail: one.person!.email!, kind: 'person' as const, tag: one.type === 'guest' ? m.add.guestTag : undefined })),
    ...(groups.data?.items ?? []).filter((one) => one._id !== group._id).map((one) => ({ id: one.email, name: one.name, detail: one.email, kind: 'group' as const })),
  ];
  const typed = search.toLowerCase();
  if (outsideAllowed && EMAIL.test(typed) && !options.some((one) => one.id === typed)) options.push({ id: typed, name: typed, detail: m.add.outsideOption(typed), kind: 'person', tag: m.members.externalTag });
  const add = useMutation({
    mutationFn: (members: GroupMemberInput[]) => session.admin.tenants.groups.members.add(group._id, members),
    onSuccess: async (result) => {
      await refresh();
      if (result.skipped.length) {
        setSkipped(result.skipped);
        setPicked([]);
        sayAdded(result, group);
        return;
      }
      sayAdded(result, group);
      onClose();
    },
    onError: (error) => setProblem(failureOf(error)),
  });
  const submit = () => {
    if (!picked.length) return setProblem(m.add.pickFirst);
    setProblem(null);
    if (!add.isPending) add.mutate(picked.map((one) => ({ email: one.id, role })));
  };
  return (
    <ConsoleDialog
      isOpen
      role="dialog"
      size="lg"
      onOpenChange={closeUnless(add.isPending, onClose)}
      icon="person-add"
      title={m.add.title(group.name)}
      lede={m.add.lede(organisation)}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={add.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="primary" isPending={add.isPending} pendingLabel={m.add.adding} onPress={submit}>
            {m.add.confirm(picked.length)}
          </FlowButton>
        </>
      }
    >
      <div className="groups-form">
        <PeoplePicker
          label={m.add.search}
          placeholder={m.add.placeholder}
          query={query}
          onQueryChange={setQuery}
          options={options}
          isLoading={people.isFetching || (Boolean(search) && groups.isFetching)}
          selected={picked}
          onChange={(next) => {
            setPicked(next);
            setProblem(null);
          }}
          chosenLabel={m.add.chosen}
          listLabel={m.add.list}
          removeLabel={m.add.remove}
          groupTag={m.add.groupTag}
          emptyText={search ? m.add.noMatch(search) : m.add.empty}
          loadingText={m.add.searching}
        />
        {!outsideAllowed ? <p className="groups-dialog-note">{m.add.guestsHidden(group.name)}</p> : null}
        <FlowChips label={m.add.roleLabel} value={role} onChange={setRole} layout="segmented">
          {roles.map((one) => (
            <FlowChip key={one} value={one}>
              {m.members.role[one]}
            </FlowChip>
          ))}
        </FlowChips>
        <p className="groups-dialog-text">{m.add.roleHelp[role]}</p>
        <p className="groups-dialog-text">{m.add.deliveryNote}</p>
        {skipped.length ? (
          <FlowNotice tone="warning">
            <ul className="groups-skipped">
              {skipped.map((one) => (
                <li key={one.email}>
                  {one.email}: {m.skipped[one.reason]}
                </li>
              ))}
            </ul>
          </FlowNotice>
        ) : null}
        {problem ? <FlowNotice tone="danger">{problem}</FlowNotice> : null}
      </div>
    </ConsoleDialog>
  );
}

interface CheckedRow {
  email: string;
  role: GroupRole;
  state: 'ready' | 'external' | 'already' | 'skipped';
  reason?: string;
}

/** Adding many members from a CSV file: the file is checked by the server first (a dry run), then the ready rows are added. */
export function UploadDialog({ session, tenantId, group, onClose, currentMembers }: MemberDialogProps & { currentMembers: () => Promise<{ email: string; role: GroupRole }[]> }) {
  const [file, setFile] = useState<{ name: string; members: GroupMemberInput[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const refresh = useRefreshGroups(tenantId);
  const check = useMutation({ mutationFn: (members: GroupMemberInput[]) => session.admin.tenants.groups.members.add(group._id, members, { dryRun: true }), onError: (error) => setProblem(failureOf(error)) });
  const add = useMutation({
    mutationFn: (members: GroupMemberInput[]) => session.admin.tenants.groups.members.add(group._id, members),
    onSuccess: async (result) => {
      notify(m.upload.done(result.added.length, rows.length - result.added.length, group.name), result.skipped.length ? 'danger' : 'success');
      onClose();
      await refresh();
    },
    onError: (error) => setProblem(failureOf(error)),
  });
  const read = async (chosen: File | undefined) => {
    if (!chosen) return;
    setProblem(null);
    check.reset();
    let text: string;
    try {
      text = await chosen.text();
    } catch {
      return setProblem(m.upload.unreadable);
    }
    const answer = readMembersFile(text);
    if (!answer.ok) {
      setFile(null);
      return setProblem(answer.problem);
    }
    setFile({ name: chosen.name, members: answer.members });
    check.mutate(answer.members);
  };
  const result = check.data;
  const rows: CheckedRow[] = file && result
    ? file.members.map((one) => {
        const added = result.added.find((row) => row.email.toLowerCase() === one.email);
        if (added) return { email: one.email, role: one.role ?? 'member', state: added.isExternal ? 'external' : 'ready' };
        if (result.alreadyMember.some((email) => email.toLowerCase() === one.email)) return { email: one.email, role: one.role ?? 'member', state: 'already' };
        const skipped = result.skipped.find((row) => row.email.toLowerCase() === one.email);
        return { email: one.email, role: one.role ?? 'member', state: 'skipped', reason: skipped ? m.skipped[skipped.reason] : undefined };
      })
    : [];
  const ready = rows.filter((row) => row.state === 'ready' || row.state === 'external');
  const download = async (current: boolean) => {
    const name = current ? `${group.emailLocalPart}-members.csv` : 'group-members-template.csv';
    saveFile(name, membersFile(current ? await currentMembers() : []));
    notify(m.upload.downloaded(name), 'info');
  };
  return (
    <ConsoleDialog
      isOpen
      role="dialog"
      size="lg"
      onOpenChange={closeUnless(add.isPending, onClose)}
      icon="upload"
      title={m.upload.title}
      lede={m.upload.lede(group.name)}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={add.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="primary" isDisabled={!result || !ready.length} isPending={add.isPending} pendingLabel={m.upload.adding} onPress={() => add.mutate(ready.map((row) => ({ email: row.email, role: row.role })))}>
            {result ? m.upload.confirm(ready.length) : m.upload.upload}
          </FlowButton>
        </>
      }
    >
      <ol className="groups-upload">
        <li>
          <span className="groups-upload__n" aria-hidden="true">
            1
          </span>
          <div className="groups-upload__body">
            <p className="groups-upload__title">{m.upload.stepFile}</p>
            <p className="groups-dialog-text">{m.upload.stepFileDetail}</p>
            <div className="groups-upload__buttons">
              <FlowButton variant="quiet" size="small" icon="download" onPress={() => void download(false)}>
                {m.upload.blank}
              </FlowButton>
              <FlowButton variant="quiet" size="small" icon="download" onPress={() => void download(true)}>
                {m.upload.current}
              </FlowButton>
            </div>
          </div>
        </li>
        <li>
          <span className="groups-upload__n" aria-hidden="true">
            2
          </span>
          <div className="groups-upload__body">
            <p className="groups-upload__title">{m.upload.stepUpload}</p>
            <input ref={input} type="file" accept=".csv,text/csv" className="ws-console-hidden" aria-label={m.upload.fileLabel} tabIndex={-1} onChange={(event) => void read(event.target.files?.[0])} />
            {file ? (
              <div className="groups-upload__file">
                <FlowIcon name="file" />
                <span className="groups-upload__filetext">
                  <span className="groups-upload__filename">{file.name}</span>
                  <span className="groups-upload__filesub" role="status">
                    {check.isPending ? m.upload.checking : result ? m.upload.summary(ready.length, rows.length - ready.length) : null}
                  </span>
                </span>
                <FlowButton
                  variant="round"
                  aria-label={m.upload.removeFile(file.name)}
                  onPress={() => {
                    setFile(null);
                    check.reset();
                    if (input.current) input.current.value = '';
                  }}
                >
                  <FlowIcon name="close" />
                </FlowButton>
              </div>
            ) : (
              <button
                type="button"
                className="groups-drop"
                data-dragging={dragging || undefined}
                onClick={() => input.current?.click()}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  void read(event.dataTransfer.files[0]);
                }}
              >
                <FlowIcon name="file" />
                <span className="groups-drop__title">{m.upload.choose}</span>
                <span className="groups-drop__detail">{m.upload.drop}</span>
              </button>
            )}
            {rows.length ? (
              <table className="groups-rows" aria-label={m.upload.rows}>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.email}>
                      <td>{row.email}</td>
                      <td>{m.members.role[row.role]}</td>
                      <td>
                        <StatusTag tone={row.state === 'ready' || row.state === 'external' ? 'success' : row.state === 'already' ? 'neutral' : 'warning'}>
                          {row.state === 'ready' ? m.upload.ready : row.state === 'external' ? m.upload.readyExternal : row.state === 'already' ? m.upload.already : (row.reason ?? m.failed.invalid)}
                        </StatusTag>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        </li>
      </ol>
      {problem ? <FlowNotice tone="danger">{problem}</FlowNotice> : null}
    </ConsoleDialog>
  );
}

/** How one member gets the group's email, set by an administrator for special cases such as a shared inbox. */
export function DeliveryDialog({ session, tenantId, group, member, onClose }: MemberDialogProps & { member: GroupMember }) {
  const [delivery, setDelivery] = useState<GroupDelivery>(member.delivery);
  const refresh = useRefreshGroups(tenantId);
  const first = firstNameOf(member);
  const save = useMutation({
    mutationFn: () => session.admin.tenants.groups.members.update(group._id, member.subject, { delivery }),
    onSuccess: async () => {
      notify(m.deliveryDialog.done(first, delivery, group.name));
      onClose();
      await refresh();
    },
  });
  return (
    <ConsoleDialog
      isOpen
      role="dialog"
      onOpenChange={closeUnless(save.isPending, onClose)}
      icon="envelope"
      title={m.deliveryDialog.title(first)}
      lede={m.deliveryDialog.lede(group.name)}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={save.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="primary" isPending={save.isPending} pendingLabel={m.saving} onPress={() => (delivery === member.delivery ? onClose() : save.mutate())}>
            {m.save}
          </FlowButton>
        </>
      }
    >
      <ChoiceGroup label={m.deliveryDialog.label} value={delivery} onChange={setDelivery}>
        {deliveries.map((one) => (
          <Choice key={one} value={one} detail={m.deliveryDialog[one][1]}>
            {m.deliveryDialog[one][0]}
          </Choice>
        ))}
      </ChoiceGroup>
      <p className="groups-note">
        <FlowIcon name="info" />
        <span>{m.deliveryDialog.note(first)}</span>
      </p>
      {save.isError ? <FlowNotice tone="danger">{failureOf(save.error)}</FlowNotice> : null}
    </ConsoleDialog>
  );
}

/** Taking a member out of the group, confirmed first. */
export function RemoveMemberDialog({ session, tenantId, group, member, onClose }: MemberDialogProps & { member: GroupMember }) {
  const refresh = useRefreshGroups(tenantId);
  const name = member.name || member.email || m.members.formerName;
  const remove = useMutation({
    mutationFn: () => session.admin.tenants.groups.members.remove(group._id, [member.subject]),
    onSuccess: async () => {
      notify(m.members.removed(name, group.name));
      onClose();
      await refresh();
    },
  });
  return (
    <ConsoleDialog
      isOpen
      onOpenChange={closeUnless(remove.isPending, onClose)}
      icon="trash"
      tone="danger"
      title={m.members.removeTitle(name, group.name)}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={remove.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="danger" isPending={remove.isPending} pendingLabel={m.working} onPress={() => remove.mutate()}>
            {m.members.removeConfirm}
          </FlowButton>
        </>
      }
    >
      <p className="groups-dialog-text">{m.members.removeBody}</p>
      {remove.isError ? <FlowNotice tone="danger">{failureOf(remove.error)}</FlowNotice> : null}
    </ConsoleDialog>
  );
}

