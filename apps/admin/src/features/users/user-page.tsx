import { useQuery } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { Session } from '@yahel/auth';
import { ConsoleBanner, ConsoleCard, ConsoleColumns, ConsoleFacts, ConsolePage, ConsolePlaceholder, ConsoleTabs, FlowButton, FlowIcon, FlowLink, FlowNotice, QuickAction, StatusTag } from '@yahel/ui';
import type { ConsoleCrumb } from '@yahel/ui';
import { useId, useState } from 'react';
import { useStore } from 'zustand';
import { notify } from '../../toast';
import { actionMessages as a, personWords as w, roleWords as r, tabMessages as t, userMessages as m } from './messages';
import { dayOf, nameOf, personOf, whenOf } from './people';
import { memberQuery, membersQuery, unitsQuery } from './queries';
import { lockOf, useMemberChange } from './user-actions';
import { CancelInviteDialog, RemoveDialog, ResetPasswordDialog, RestoreDataDialog, SuspendDialog } from './user-dialogs';
import { UserActivity } from './user-activity';
import { AliasesPanel, EditPanel, GroupsPanel, RolePanel, UnitPanel } from './user-panels';
import { UserSecurity } from './user-security';
import { PersonFace, PersonStatus } from './users-page';
import { unitOf, unitsOrRoot } from './units';

export interface UserPageProps {
  session: Session;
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

type Open = 'reset' | 'suspend' | 'remove' | 'cancelInvite' | 'restoreData' | 'edit' | 'unit' | 'role' | 'aliases' | 'groups';

/** One person: who they are, their state, quick actions, and a card for each part of their account. */
export function UserPage({ session, tenantId, memberId, slot, organisation, crumbs, crumbsLabel, tab = 'overview', onTab }: UserPageProps) {
  const [localTab, setLocalTab] = useState<UserTab>(tab);
  const shownTab = onTab ? tab : localTab;
  const me = useStore(session.store, (state) => state.profile);
  const member = useQuery(memberQuery(session, tenantId, memberId));
  const everyone = useQuery(membersQuery(session, tenantId));
  const unitList = useQuery(unitsQuery(session, tenantId));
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
  const canSuspend = !person.isYou;
  const canDelete = !person.isYou;
  const canRole = !person.isYou && data.role !== 'GUEST';
  const suspendReason = lock ?? (invited ? a.whyNot.suspendInvited(Short) : null);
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
        <FlowButton variant="round" aria-label={m.editName} onPress={() => setOpen('edit')}>
          <FlowIcon name="pencil" />
        </FlowButton>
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
                  <FlowButton size="small" onPress={() => run.mutate({ kind: 'resend' })} isPending={pending('resend')} pendingLabel={a.working} isDisabled={run.isPending}>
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
              {m.invitedBody(dayOf(data.inviteExpiresAt))}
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
            <PersonStatus person={person} />
            <StatusTag tone="info">{w.role[data.role]}</StatusTag>
            {unit ? (
              <FlowButton variant="chip" icon="folder" aria-label={m.unitChip(unit.name)} onPress={() => setOpen('unit')} isDisabled={units.length < 2}>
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
        <div className="ws-console-quickrow" role="toolbar" aria-label={m.quick}>
          <QuickAction icon="key" isDisabled reason={invited ? a.whyNot.resetInvited(Short) : a.whyNot.reset}>
            {a.resetPassword}
          </QuickAction>
          {person.email ? (
            <a className="ws-console-quick" href={`mailto:${person.email}`}>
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
          <QuickAction icon="sign-out" isDisabled reason={a.whyNot.signOut}>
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
      }
    >
      <ConsoleTabs
        label={t.label(short)}
        selected={shownTab}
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
                      <ConsoleCard title={m.addresses} subtitle={m.notShared} icon="at" action={<FlowButton variant="link" onPress={() => setOpen('aliases')}>{m.manage}</FlowButton>}>
                        <ul className="user-addresses">
                          <li>
                            {person.email ? <span className="user-addresses__primary">{person.email}</span> : <span className="user-empty">{m.notShared}</span>}
                            <span className="user-pill">{m.primary}</span>
                          </li>
                        </ul>
                      </ConsoleCard>
                      <ConsoleCard title={m.groups} subtitle={m.notShared} icon="people-outline" action={<FlowButton variant="link" onPress={() => setOpen('groups')}>{m.manage}</FlowButton>}>
                        {null}
                      </ConsoleCard>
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
                      <ConsoleCard title={m.profile} icon="person" action={<FlowButton variant="link" onPress={() => setOpen('edit')}>{m.edit}</FlowButton>}>
                        <ConsoleFacts
                          facts={[
                            { label: m.personalEmail, value: m.notShared, empty: true },
                            { label: m.phone, value: m.notShared, empty: true },
                            { label: m.jobTitle, value: data.profile.employee.jobTitle || m.addJobTitle, empty: !data.profile.employee.jobTitle },
                            { label: m.department, value: data.profile.employee.department || m.addDepartment, empty: !data.profile.employee.department },
                          ]}
                        />
                      </ConsoleCard>
                      <ConsoleCard title={m.deletedData} subtitle={m.deletedDataBody(short)} icon="history" action={<FlowButton variant="link" onPress={() => setOpen('restoreData')}>{m.restore}</FlowButton>}>
                        {null}
                      </ConsoleCard>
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
          { id: 'security', label: t.security, content: <UserSecurity name={short} organisation={organisation} slot={slot} /> },
          { id: 'activity', label: t.activity, content: <UserActivity name={short} organisation={organisation} slot={slot} /> },
        ]}
      />

      <ResetPasswordDialog isOpen={open === 'reset'} onClose={close} name={short} />
      <RestoreDataDialog isOpen={open === 'restoreData'} onClose={close} name={short} />
      <SuspendDialog isOpen={open === 'suspend'} onClose={close} name={short} address={person.email} run={run} />
      <RemoveDialog isOpen={open === 'remove'} onClose={close} name={short} run={run} canSuspend={data.status === 'active'} />
      <CancelInviteDialog isOpen={open === 'cancelInvite'} onClose={close} name={short} run={run} />
      {open === 'edit' ? <EditPanel isOpen onClose={close} name={short} person={person} run={run} /> : null}
      {open === 'unit' ? <UnitPanel isOpen onClose={close} name={short} person={person} units={units} everyone={people} run={run} /> : null}
      {open === 'role' ? <RolePanel isOpen onClose={close} name={short} person={person} organisation={organisation} lock={lock} run={run} /> : null}
      <AliasesPanel isOpen={open === 'aliases'} onClose={close} name={short} person={person} />
      <GroupsPanel isOpen={open === 'groups'} onClose={close} name={short} session={session} tenantId={tenantId} />
    </ConsolePage>
  );
}
