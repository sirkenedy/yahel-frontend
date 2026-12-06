import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { GroupMember, GroupRole, Page, WorkspaceGroup } from '@yahel/api-client';
import { AccountFace, ConsoleCard, ConsoleColumns, ConsoleFacts, ConsolePage, ConsolePlaceholder, ConsoleTabs, FlowButton, FlowIcon, FlowLink, FlowNotice, StatusTag } from '@yahel/ui';
import { useState } from 'react';
import { notify } from '../../toast';
import type { AccessBundle } from './access';
import { AccessEditor, AccessGrid, AccessTypeLine, bundleOf, plainWords, Ticks, typeIcons } from './access-editor';
import { failureOf, isGone } from './feedback';
import { DeleteDialog, MakeSecurityDialog, RenameDialog } from './group-dialogs';
import { isSecurity } from './group-facts';
import { GroupTile } from './group-tile';
import { AddMembersDialog, UploadDialog } from './member-dialogs';
import { MembersTab } from './members-tab';
import type { MemberFilter } from './members-tab';
import { groupsMessages as m } from './messages';
import type { GroupsPageProps } from './page-props';
import { groupMembersSummaryQuery, groupQuery, useRefreshGroups } from './queries';
import './groups.css';

export type GroupTab = 'overview' | 'members' | 'access';

/** What the group page's address holds: the tab, a dialog to open, and whether access is being edited. */
export interface GroupSearch {
  tab?: Exclude<GroupTab, 'overview'>;
  dialog?: 'add' | 'upload';
  edit?: true;
}

export interface GroupPageProps extends GroupsPageProps {
  groupId: string;
  search: GroupSearch;
  onSearch: (next: GroupSearch) => void;
}

/** One group: its overview, members and access settings, with its quick actions. */
export function GroupPage(props: GroupPageProps) {
  const { session, tenantId, slot, groupId, crumbs, crumbsLabel } = props;
  const group = useQuery(groupQuery(session, tenantId, groupId));
  const back = { href: `/u/${slot}/groups`, label: m.back };
  if (!group.data)
    return (
      <ConsolePage wide crumbs={[...crumbs, { label: m.loading }]} crumbsLabel={crumbsLabel} back={back} title={group.isError && isGone(group.error) ? m.group.goneTitle : m.title}>
        {group.isError && isGone(group.error) ? (
          <ConsolePlaceholder
            icon="people-outline"
            title={m.group.goneTitle}
            action={
              <FlowLink variant="link" href={back.href}>
                {m.group.backToGroups}
              </FlowLink>
            }
          >
            {m.group.gone}
          </ConsolePlaceholder>
        ) : group.isError ? (
          <FlowNotice tone="danger" actions={<FlowButton onPress={() => void group.refetch()}>{m.tryAgain}</FlowButton>}>
            {m.failedLoad}
          </FlowNotice>
        ) : (
          <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />
        )}
      </ConsolePage>
    );
  return <LoadedGroup {...props} group={group.data} />;
}

function LoadedGroup({ session, tenantId, organisation, slot, crumbs, crumbsLabel, search, onSearch, group }: GroupPageProps & { group: WorkspaceGroup }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<'rename' | 'delete' | 'security' | null>(null);
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('all');
  const tab: GroupTab = search.tab ?? 'overview';
  const security = isSecurity(group);
  const to = (next: GroupSearch) => onSearch(next);
  const copy = () => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(group.email).then(() => notify(m.group.copied));
  };
  const currentMembers = async () => {
    const rows: { email: string; role: GroupRole }[] = [];
    for (let page: number | null = 1; page; ) {
      const answer: Page<GroupMember> = await session.admin.tenants.groups.members.list(group._id, { page, limit: 100 });
      rows.push(...answer.items.filter((one) => one.email).map((one) => ({ email: one.email!, role: one.role })));
      page = answer.meta.nextPage;
    }
    return rows;
  };

  const tabs = [
    { id: 'overview', label: m.group.overview, content: <Overview session={session} tenantId={tenantId} organisation={organisation} group={group} onTab={(next, filter) => {
      if (filter) setMemberFilter(filter);
      to({ tab: next });
    }} onDialog={setDialog} /> },
    { id: 'members', label: m.group.membersTab, badge: String(group.memberCount), content: <MembersTab session={session} tenantId={tenantId} organisation={organisation} slot={slot} group={group} filter={memberFilter} onFilter={setMemberFilter} /> },
    { id: 'access', label: m.group.accessTab, content: <AccessTab session={session} tenantId={tenantId} organisation={organisation} group={group} editing={Boolean(search.edit)} onEditing={(edit) => to({ tab: 'access', edit: edit || undefined })} /> },
  ];

  return (
    <ConsolePage
      wide
      crumbs={[...crumbs, { label: group.name }]}
      crumbsLabel={crumbsLabel}
      back={{ href: `/u/${slot}/groups`, label: m.back }}
      headCard
      leading={<GroupTile size="large" />}
      title={group.name}
      titleAction={
        <FlowButton variant="round" aria-label={m.group.rename} onPress={() => setDialog('rename')}>
          <FlowIcon name="pencil" />
        </FlowButton>
      }
      lede={
        <>
          <span className="groups-lede__address">
            {group.email}
            <FlowButton variant="round" aria-label={m.group.copy} onPress={copy}>
              <FlowIcon name="copy" />
            </FlowButton>
          </span>
          <span className="groups-lede">
            <StatusTag tone="info" icon={typeIcons[group.accessType]}>
              {m.type[group.accessType]}
            </StatusTag>
            {security ? (
              <StatusTag tone="success" icon="shield-outline">
                {m.labels.security}
              </StatusTag>
            ) : null}
            <StatusTag>{m.labels.mailing}</StatusTag>
            <span className="groups-lede__count">{m.group.members(group.memberCount)}</span>
          </span>
        </>
      }
      headExtra={
        <div className="groups-quick" role="toolbar" aria-label={m.group.quick}>
          <FlowButton variant="primary" size="small" icon="person-add" onPress={() => to({ ...search, dialog: 'add' })}>
            {m.group.add}
          </FlowButton>
          <FlowButton variant="quiet" size="small" icon="upload" onPress={() => to({ ...search, dialog: 'upload' })}>
            {m.group.upload}
          </FlowButton>
          <FlowLink variant="quiet" size="small" icon="inspect" href={`/u/${slot}/groups/inspect?group=${group._id}`}>
            {m.group.inspect}
          </FlowLink>
        </div>
      }
    >
      <ConsoleTabs label={m.group.tabs} tabs={tabs} selected={tab} onChange={(id) => to({ tab: id === 'overview' ? undefined : (id as GroupSearch['tab']) })} />
      {search.dialog === 'add' ? <AddMembersDialog session={session} tenantId={tenantId} group={group} organisation={organisation} onClose={() => to({ ...search, dialog: undefined })} /> : null}
      {search.dialog === 'upload' ? <UploadDialog session={session} tenantId={tenantId} group={group} currentMembers={currentMembers} onClose={() => to({ ...search, dialog: undefined })} /> : null}
      {dialog === 'rename' ? <RenameDialog session={session} tenantId={tenantId} group={group} onClose={() => setDialog(null)} /> : null}
      {dialog === 'delete' ? (
        <DeleteDialog
          session={session}
          tenantId={tenantId}
          group={group}
          onClose={() => setDialog(null)}
          onDeleted={() => {
            queryClient.removeQueries({ queryKey: groupQuery(session, tenantId, group._id).queryKey });
            void navigate({ to: '/u/$slot/groups', params: { slot } });
          }}
        />
      ) : null}
      {dialog === 'security' ? (
        <MakeSecurityDialog
          session={session}
          tenantId={tenantId}
          group={group}
          organisation={organisation}
          externalCount={group.externalCount}
          onClose={() => setDialog(null)}
          onReview={(where) => {
            if (where === 'members') setMemberFilter('external');
            to({ tab: where, edit: where === 'access' ? true : undefined });
          }}
        />
      ) : null}
    </ConsolePage>
  );
}

function Overview({ session, tenantId, organisation, group, onTab, onDialog }: { session: GroupPageProps['session']; tenantId: string; organisation: string; group: WorkspaceGroup; onTab: (tab: Exclude<GroupTab, 'overview'>, filter?: MemberFilter) => void; onDialog: (dialog: 'rename' | 'delete' | 'security') => void }) {
  const summary = useQuery(groupMembersSummaryQuery(session, tenantId, group._id));
  const counts = summary.data?.meta.counts;
  const security = isSecurity(group);
  const bundle = bundleOf(group);
  const faces = (summary.data?.items ?? []).filter((one) => one.kind === 'user');
  return (
    <div className="groups-overview">
      <ConsoleColumns
        start={
          <>
            <ConsoleCard
              title={m.group.about}
              action={
                <FlowButton variant="quiet" size="small" icon="pencil" onPress={() => onDialog('rename')}>
                  {m.group.edit}
                </FlowButton>
              }
            >
              <div className="groups-facts">
              <ConsoleFacts
                facts={[
                  { label: m.group.address, value: group.email },
                  { label: m.group.description, value: group.description || m.group.noDescription, empty: !group.description },
                  {
                    label: m.group.labels,
                    value: (
                      <span className="groups-tags">
                        <StatusTag>{m.labels.mailing}</StatusTag>
                        {security ? <StatusTag>{m.labels.security}</StatusTag> : null}
                      </span>
                    ),
                  },
                  { label: m.group.created, value: m.group.notYet, empty: true },
                ]}
              />
              </div>
            </ConsoleCard>
            <ConsoleCard
              title={m.group.accessCard}
              action={
                <FlowButton variant="quiet" size="small" onPress={() => onTab('access')}>
                  {m.group.viewAll}
                </FlowButton>
              }
            >
              <AccessTypeLine type={group.accessType} organisation={organisation} />
              <Ticks items={plainWords(bundle, organisation, security).slice(0, 3)} />
            </ConsoleCard>
          </>
        }
        end={
          <>
            <ConsoleCard
              title={m.group.membersCard}
              action={
                <FlowButton variant="quiet" size="small" onPress={() => onTab('members')}>
                  {m.group.seeAll}
                </FlowButton>
              }
            >
              <div className="groups-stats">
                <span className="groups-stat">
                  <span className="groups-stat__n">{group.memberCount}</span>
                  <span className="groups-stat__label">{m.group.inTotal}</span>
                </span>
                <span className="groups-stat">
                  <span className="groups-stat__n">{counts?.owners ?? '–'}</span>
                  <span className="groups-stat__label">{m.group.owners}</span>
                </span>
                <span className="groups-stat">
                  <span className="groups-stat__n">{counts?.managers ?? '–'}</span>
                  <span className="groups-stat__label">{m.group.managers}</span>
                </span>
              </div>
              {faces.length || group.externalCount ? (
                <div className="groups-faces">
                  <span className="groups-faces__row" aria-hidden="true">
                    {faces.map((one) => (
                      <AccountFace key={one.subject} name={one.name ?? one.email ?? ''} email={one.email ?? ''} toneKey={one.subject} />
                    ))}
                  </span>
                  {group.externalCount ? (
                    <FlowButton variant="link" onPress={() => onTab('members', 'external')}>
                      {m.group.external(group.externalCount)}
                    </FlowButton>
                  ) : null}
                </div>
              ) : null}
            </ConsoleCard>
            <ConsoleCard title={m.group.adminRoles}>
              {security ? (
                <div className="groups-secure">
                  <span className="groups-secure__mark" aria-hidden="true">
                    <FlowIcon name="shield-outline" />
                  </span>
                  <span>
                    <span className="groups-secure__title">{m.group.isSecurity}</span>
                    <span className="groups-secure__detail">{m.group.isSecurityDetail}</span>
                  </span>
                </div>
              ) : (
                <p className="groups-card__sub">{m.group.adminRolesLede}</p>
              )}
              <div>
                {security ? (
                  <FlowButton variant="quiet" size="small" onPress={() => notify(m.group.assignRoleSoon(group.name), 'info')}>
                    {m.group.assignRole}
                  </FlowButton>
                ) : (
                  <FlowButton variant="quiet" size="small" icon="shield-outline" onPress={() => onDialog('security')}>
                    {m.group.makeSecurity}
                  </FlowButton>
                )}
              </div>
            </ConsoleCard>
          </>
        }
      />
      <section className="groups-card groups-delete" aria-labelledby="groups-delete-title">
        <span>
          <h2 id="groups-delete-title" className="groups-delete__title">
            {m.group.deleteTitle(group.name)}
          </h2>
          <span className="groups-card__sub">{m.group.deleteDetail}</span>
        </span>
        <FlowButton variant="destructive" icon="trash" onPress={() => onDialog('delete')}>
          {m.group.delete}
        </FlowButton>
      </section>
    </div>
  );
}

function AccessTab({ session, tenantId, organisation, group, editing, onEditing }: { session: GroupPageProps['session']; tenantId: string; organisation: string; group: WorkspaceGroup; editing: boolean; onEditing: (edit: boolean) => void }) {
  const security = isSecurity(group);
  const [draft, setDraft] = useState<AccessBundle | null>(null);
  const refresh = useRefreshGroups(tenantId);
  const bundle = draft ?? bundleOf(group);
  const save = useMutation({
    mutationFn: (next: AccessBundle) => session.admin.tenants.groups.updateAccessSettings(group._id, next),
    onSuccess: async (saved) => {
      notify(m.access.saved(group.name, m.type[saved.accessType], group.allowExternalMembers && !saved.allowExternalMembers && group.externalCount > 0));
      setDraft(null);
      onEditing(false);
      await refresh();
    },
  });
  if (editing)
    return (
      <div className="groups-card">
        <div className="groups-access-layout">
          <AccessEditor bundle={bundle} organisation={organisation} isSecurity={security} onChange={setDraft} />
          <aside className="groups-plain" aria-label={m.access.plainTitle}>
            <p className="groups-eyebrow">{m.access.plainTitle}</p>
            <Ticks items={plainWords(bundle, organisation, security)} />
          </aside>
        </div>
        {save.isError ? <FlowNotice tone="danger">{failureOf(save.error)}</FlowNotice> : null}
        <div className="groups-actions">
          <FlowButton
            variant="quiet"
            isDisabled={save.isPending}
            onPress={() => {
              setDraft(null);
              onEditing(false);
            }}
          >
            {m.cancel}
          </FlowButton>
          <FlowButton variant="primary" isPending={save.isPending} pendingLabel={m.saving} onPress={() => save.mutate(bundle)}>
            {m.access.saveChanges}
          </FlowButton>
        </div>
      </div>
    );
  return (
    <div className="groups-card">
      <div className="groups-access-head">
        <AccessTypeLine type={group.accessType} organisation={organisation} eyebrow={m.access.typeTitle} />
        <FlowButton variant="quiet" size="small" icon="pencil" onPress={() => onEditing(true)}>
          {m.access.edit}
        </FlowButton>
      </div>
      <AccessGrid bundle={bundle} organisation={organisation} isSecurity={security} />
      <div className="groups-facts">
      <ConsoleFacts
        facts={[
          { label: m.access.whoCanJoin, value: m.access.join(group.joinPolicy, organisation)[0] },
          { label: m.access.externalMembers, value: m.access.externalValue(group.allowExternalMembers, group.allowUserInviteExternal, security) },
        ]}
      />
      </div>
    </div>
  );
}
