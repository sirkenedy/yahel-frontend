import { useQuery } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { ConsoleBanner, ConsoleCard, ConsoleColumns, ConsoleFacts, ConsolePage, ConsolePlaceholder, ConsoleTabs, FlowButton, FlowIcon, FlowLink, FlowNotice, QuickAction, StatusTag } from '@yahel/ui';
import type { ConsoleCrumb } from '@yahel/ui';
import { useId, useState } from 'react';
import { useStore } from 'zustand';
import { notify } from '../../toast';
import { actionMessages as a, moreMessages as more, personWords as w, roleWords as r, tabMessages as t, userMessages as m } from './messages';
import { daysLeftOf } from './more-menu';
import { guestEmailOf } from './guests';
import { dayOf, isGuest, mailtoOf, nameOf, personOf, whenOf } from './people';
import { aliasesQuery, memberQuery, membersQuery, unitsQuery } from './queries';
import { guardOf, lockOf, useMemberChange } from './user-actions';
import { CancelInviteDialog, DeleteUserDialog, ResetPasswordDialog, RestoreDataDialog, SignOutDialog, SuspendDialog } from './user-dialogs';
import { UserActivity } from './user-activity';
import { GroupsCard, GroupsPanel } from './user-groups';
import { AliasesPanel, EditPanel, RolePanel, UnitPanel } from './user-panels';
import { UserSecurity } from './user-security';
import { PersonFace, PersonStatus } from './users-page';
import { unitOf, unitsOrRoot } from '../../shared/units';

export interface UserPageProps {
  session: AdminSession;
  tenantId: string;
  memberId: string;
  slot: string;
  organisation: string;
  /** The trail to Users; this person's name is added to it. */
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
  /** The tab shown, kept in the address. */
  tab?: UserTab;
  onTab?: (tab: UserTab) => void;
}

export type UserTab = 'overview' | 'security' | 'activity';

type Open = 'reset' | 'signOut' | 'suspend' | 'remove' | 'cancelInvite' | 'restoreData' | 'edit' | 'unit' | 'role' | 'aliases' | 'groups';

/** One person: who they are, their state, quick actions, and a card for each part of their account. */
export function UserPage({ session, tenantId, memberId, slot, organisation, crumbs, crumbsLabel, tab = 'overview', onTab }: UserPageProps) {
  const [localTab, setLocalTab] = useState<UserTab>(tab);
  const shownTab = onTab ? tab : localTab;
  const me = useStore(session.store, (state) => state.profile);
  const member = useQuery(memberQuery(session, tenantId, memberId));
  const everyone = useQuery(membersQuery(session, tenantId));
  const unitList = useQuery(unitsQuery(session, tenantId));
  const removed = member.data?.status === 'removed';
  const canEdit = !!member.data && !removed;
  // Only the person can rename a personal account; the organisation can still edit its profile.
  const canRename = canEdit && member.data?.person?.accountType !== 'personal';
  // A guest keeps its guest ID: no aliases and no other primary address.
  const canAlias = canRename && member.data?.type !== 'guest';
  const aliases = useQuery({ ...aliasesQuery(session, tenantId, memberId), enabled: canAlias });
  const [open, setOpen] = useState<Open | null>(null);
  const reasonId = useId();
  const lockId = useId();
  const usersHref = `/u/${slot}/users`;
  const person = member.data ? personOf(member.data, me) : null;
  const short = person?.name?.split(' ')[0] ?? a.thisPerson;
  const Short = person?.name?.split(' ')[0] ?? a.ThisPerson;
  const run = useMemberChange({ session, tenantId, slot, memberId, name: short }, () => setOpen(null));

  if (member.isPending) return <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />;
  if (member.isError || !person) {
    const gone = isApiError(member.error) && (member.error.status === 404 || member.error.code === 'RESOURCE_NOT_FOUND');
    return (
      <ConsolePage crumbs={crumbs} crumbsLabel={crumbsLabel} title={w.unnamed}>
        {gone ? (
          <ConsolePlaceholder
            icon="person"
            title={m.gone}
            action={
              <FlowLink href={usersHref} variant="quiet">
                {m.toUsers}
              </FlowLink>
            }
          >
            {null}
          </ConsolePlaceholder>
        ) : (
          <FlowNotice tone="danger" actions={<FlowButton onPress={() => void member.refetch()}>{m.tryAgain}</FlowButton>}>
            {m.failed}
          </FlowNotice>
        )}
      </ConsolePage>
    );
  }

  const { member: data } = person;
  const people = (everyone.data?.items ?? []).map((other) => personOf(other, me));
  const units = unitList.data ? unitsOrRoot(unitList.data, tenantId, organisation) : [];
  const unit = unitOf(data, units);
  const name = nameOf(person);
  const lock = everyone.data ? lockOf(person, people, Short) : a.working;
  const invited = data.status === 'invited';
  // As the prototype has it: nobody suspends, removes or changes the role of their own account here, and a guest has no admin role.
  const canSuspend = !person.isYou && !removed;
  const canDelete = !person.isYou && !removed;
  const canRole = !person.isYou && data.role !== 'GUEST' && !removed;
  const daysLeft = removed ? daysLeftOf(data.restorableUntil) : null;
  const suspendReason = lock ?? (invited ? a.whyNot.suspendInvited(Short) : null);
  const guard = guardOf(person);
  const resetGuard = guard ?? (invited ? a.whyNot.resetInvited(Short) : null);
  const { contact, employee } = data.profile;
  const manager = employee.manager;
  const managerName = manager ? (manager.displayName ?? manager.email ?? m.formerMember) : null;
  const aliasItems = aliases.data?.items ?? [];
  const close = () => setOpen(null);
  const pending = (kind: string) => run.isPending && run.variables?.kind === kind;
  const roleWords = data.role === 'ADMIN' ? { name: r.ADMIN.name, about: r.ADMIN.about(organisation) } : data.role === 'OWNER' ? { name: r.OWNER.name, about: r.OWNER.about(organisation) } : r[data.role];
  const added = whenOf(data.createdAt);
  const copy = () => {
    if (!person.email || !navigator.clipboard) return;
    void navigator.clipboard.writeText(person.email).then(() => notify(m.copied));
  };

  return (
    <ConsolePage
      crumbs={[...crumbs, { label: name }]}
      crumbsLabel={crumbsLabel}
      back={{ href: usersHref, label: m.usersBack }}
      headCard
      titleAction={
        canRename ? (
          <FlowButton variant="round" aria-label={canAlias ? m.editName : m.editGuestName} onPress={() => setOpen('edit')}>
            <FlowIcon name="pencil" />
          </FlowButton>
        ) : undefined
      }
      notice={
        <>
          {data.status === 'invited' ? (
            <ConsoleBanner
              tone="info"
              icon="envelope"
              title={m.invitedTitle(Short)}
              action={
                <>
                  <FlowButton size="small" onPress={() => run.mutate({ kind: 'resend', guest: data.type === 'guest' ? { email: guestEmailOf(data) } : undefined })} isPending={pending('resend')} pendingLabel={a.working} isDisabled={run.isPending}>
                    {a.resend}
                  </FlowButton>
                  {canDelete ? (
                    <FlowButton size="small" onPress={() => setOpen('cancelInvite')} isDisabled={!!lock || run.isPending}>
                      {a.cancelInvite}
                    </FlowButton>
                  ) : null}
                </>
              }
            >
              {data.inviteSentTo ? m.invitedSentTo(data.inviteSentTo) : m.invitedBody(dayOf(data.inviteExpiresAt))}
            </ConsoleBanner>
          ) : null}
          {removed ? (
            <ConsoleBanner
              tone="danger"
              icon="trash"
              title={m.deletedTitle(Short)}
              action={
                daysLeft !== null ? (
                  <FlowButton variant="primary" onPress={() => run.mutate({ kind: 'restore' })} isPending={pending('restore')} pendingLabel={a.working} isDisabled={run.isPending}>
                    {m.restore}
                  </FlowButton>
                ) : undefined
              }
            >
              {daysLeft !== null ? m.deletedBody : m.deletedGone}
            </ConsoleBanner>
          ) : null}
          {data.status === 'suspended' ? (
            <ConsoleBanner
              tone="warning"
              icon="pause-bars"
              title={m.suspendedTitle(Short)}
              action={
                canSuspend ? (
                  <FlowButton variant="primary" onPress={() => run.mutate({ kind: 'reactivate' })} isPending={pending('reactivate')} pendingLabel={a.working} isDisabled={!!lock || run.isPending}>
                    {a.restoreAccess}
                  </FlowButton>
                ) : undefined
              }
            >
              {m.suspendedBody}
            </ConsoleBanner>
          ) : null}
        </>
      }
      leading={<PersonFace person={person} size="large" />}
      title={name}
      lede={
        <>
          {person.email ? (
            <span className="user-lede__address">
              {person.email}
              <FlowButton variant="round" aria-label={m.copyAddress} onPress={copy}>
                <FlowIcon name="copy" />
              </FlowButton>
            </span>
          ) : null}
          <span className="user-lede">
            {removed ? <StatusTag tone="danger">{m.deletedChip}</StatusTag> : <PersonStatus person={person} />}
            {removed && daysLeft !== null ? <span className="user-lede__left">{more.daysLeft(daysLeft)}</span> : null}
            <StatusTag tone="info">{w.role[data.role]}</StatusTag>
            {unit && removed ? (
              <StatusTag icon="folder">{unit.name}</StatusTag>
            ) : unit ? (
              <FlowButton variant="chip" icon="folder" aria-label={m.unitChip(unit.name)} onPress={() => (isGuest(person) ? notify(a.unit.guestStays, 'info') : setOpen('unit'))} isDisabled={units.length < 2}>
                {unit.name}
                <FlowIcon name="chevron-down" />
              </FlowButton>
            ) : null}
          </span>
          <span className="user-lede__when">
            {data.lastSignInAt ? m.lastSignedIn(whenOf(data.lastSignInAt) ?? '') : m.notSignedIn}
            {added ? ` · ${m.added(added)}` : null}
          </span>
        </>
      }
      headExtra={
        removed ? undefined : (
        <div className="ws-console-quickrow" role="toolbar" aria-label={m.quick}>
          <QuickAction icon="key" onPress={() => setOpen('reset')} isDisabled={!!resetGuard} reason={resetGuard}>
            {a.resetPassword}
          </QuickAction>
          {person.email ? (
            <a className="ws-console-quick" href={mailtoOf([person.email]) ?? undefined}>
              <span className="ws-console-quick__icon" aria-hidden="true">
                <FlowIcon name="mail" />
              </span>
              <span>{a.sendEmail}</span>
            </a>
          ) : (
            <QuickAction icon="mail" isDisabled reason={a.whyNot.email}>
              {a.sendEmail}
            </QuickAction>
          )}
          <QuickAction icon="sign-out" onPress={() => setOpen('signOut')} isDisabled={!!guard || run.isPending} reason={guard}>
            {a.signOut}
          </QuickAction>
          {!canSuspend ? null : data.status === 'suspended' ? (
            <QuickAction icon="check-circle" onPress={() => run.mutate({ kind: 'reactivate' })} isDisabled={!!lock || run.isPending} reason={lock}>
              {m.restore}
            </QuickAction>
          ) : (
            <QuickAction icon="pause-bars" onPress={() => setOpen('suspend')} isDisabled={!!suspendReason || data.status !== 'active' || run.isPending} reason={suspendReason}>
              {a.suspend}
            </QuickAction>
          )}
        </div>
        )
      }
    >
      <ConsoleTabs
        label={t.label(short)}
        selected={removed ? 'overview' : shownTab}
        onChange={(next) => (onTab ? onTab(next as UserTab) : setLocalTab(next as UserTab))}
        tabs={[
          {
            id: 'overview',
            label: t.overview,
            content: (
              <div className="user-tab">
                <ConsoleColumns
                  start={
                    <>
                      <ConsoleCard
                        title={m.addresses}
                        subtitle={aliases.data ? m.aliasLine(aliases.data.meta.total) : removed ? undefined : canAlias ? m.notShared : m.aliasLine(0)}
                        icon="at"
                        action={canAlias ? <FlowButton variant="link" onPress={() => setOpen('aliases')}>{m.manage}</FlowButton> : undefined}
                      >
                        <ul className="user-addresses">
                          <li>
                            {person.email ? <span className="user-addresses__primary">{person.email}</span> : <span className="user-empty">{m.notShared}</span>}
                            <span className="user-pill">{m.primary}</span>
                          </li>
                          {aliasItems.map((alias) => (
                            <li key={alias._id}>
                              <span>{alias.address}</span>
                              <span className="user-pill">{m.alias}</span>
                            </li>
                          ))}
                        </ul>
                      </ConsoleCard>
                      {removed ? null : <GroupsCard session={session} tenantId={tenantId} memberId={memberId} onManage={() => setOpen('groups')} />}
                      <ConsoleCard title={m.role} icon="crown" action={canRole ? <FlowButton variant="link" onPress={() => setOpen('role')}>{m.change}</FlowButton> : undefined}>
                        <p className="user-role">
                          <span>{roleWords.name}</span>
                          <span>{roleWords.about}</span>
                        </p>
                      </ConsoleCard>
                    </>
                  }
                  end={
                    <>
                      <ConsoleCard title={m.storage} subtitle={m.notShared} icon="database">
                        <span className="user-storage" aria-hidden="true" />
                      </ConsoleCard>
                      <ConsoleCard title={m.profile} icon="person" action={canEdit ? <FlowButton variant="link" onPress={() => setOpen('edit')}>{m.edit}</FlowButton> : undefined}>
                        <ConsoleFacts
                          facts={[
                            { label: m.personalEmail, value: contact.email || m.addPersonalEmail, empty: !contact.email },
                            { label: m.phone, value: contact.phone || m.addPhone, empty: !contact.phone },
                            { label: m.jobTitle, value: employee.jobTitle || m.addJobTitle, empty: !employee.jobTitle },
                            { label: m.department, value: employee.department || m.addDepartment, empty: !employee.department },
                            ...(manager && managerName ? [{ label: m.manager, value: manager.isFormerMember && managerName !== m.formerMember ? m.managerFormer(managerName) : managerName }] : []),
                          ]}
                        />
                      </ConsoleCard>
                      {removed ? null : (
                        <ConsoleCard title={m.deletedData} subtitle={m.deletedDataBody(short)} icon="history" action={<FlowButton variant="link" onPress={() => setOpen('restoreData')}>{m.restore}</FlowButton>}>
                          {null}
                        </ConsoleCard>
                      )}
                    </>
                  }
                />
                {canDelete ? (
                  <section className="ws-console-card user-remove" aria-labelledby={reasonId}>
                    <span className="user-remove__text">
                      <h2 id={reasonId} className="user-remove__title">
                        {m.removeTitle(short, organisation)}
                      </h2>
                      <span className="user-remove__body">{m.removeBody}</span>
                    </span>
                    <FlowButton variant="destructive" icon="trash" onPress={() => setOpen('remove')} isDisabled={!!lock || run.isPending} aria-describedby={lock ? lockId : undefined}>
                      {m.removeUser}
                    </FlowButton>
                    {lock ? (
                      <span id={lockId} className="ws-console-hidden">
                        {lock}
                      </span>
                    ) : null}
                  </section>
                ) : null}
              </div>
            ),
          },
          {
            id: 'security',
            label: t.security,
            content: member.data ? <UserSecurity session={session} tenantId={tenantId} memberId={memberId} name={short} organisation={organisation} slot={slot} member={member.data} guard={guard} resetGuard={resetGuard} run={run} onReset={() => setOpen('reset')} onSignOut={() => setOpen('signOut')} /> : null,
          },
          { id: 'activity', label: t.activity, content: <UserActivity name={short} organisation={organisation} slot={slot} /> },
        ].filter(({ id }) => !removed || id === 'overview')}
      />

      <ResetPasswordDialog isOpen={open === 'reset'} onClose={close} name={short} session={session} tenantId={tenantId} memberId={memberId} />
      <SignOutDialog isOpen={open === 'signOut'} onClose={close} name={short} run={run} />
      <RestoreDataDialog isOpen={open === 'restoreData'} onClose={close} name={short} />
      <SuspendDialog isOpen={open === 'suspend'} onClose={close} name={short} address={person.email} run={run} />
      {open === 'remove' ? <DeleteUserDialog onClose={close} person={person} context={{ session, tenantId, slot, memberId, name: short }} /> : null}
      <CancelInviteDialog isOpen={open === 'cancelInvite'} onClose={close} name={short} run={run} />
      {open === 'edit' ? <EditPanel isOpen onClose={close} name={short} person={person} session={session} tenantId={tenantId} organisation={organisation} /> : null}
      {open === 'unit' ? <UnitPanel isOpen onClose={close} name={short} person={person} units={units} everyone={people} run={run} /> : null}
      {open === 'role' ? <RolePanel isOpen onClose={close} name={short} person={person} organisation={organisation} lock={lock} run={run} /> : null}
      {open === 'aliases' ? <AliasesPanel isOpen onClose={close} name={short} person={person} session={session} tenantId={tenantId} aliases={aliases} /> : null}
      {open === 'groups' ? <GroupsPanel onClose={close} name={short} Name={Short} isGuest={isGuest(person)} session={session} tenantId={tenantId} memberId={memberId} /> : null}
    </ConsolePage>
  );
}
