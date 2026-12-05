import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { isApiError } from '@yahel/api-client';
import type { AudienceMember, TargetAudience, TargetAudienceApp } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { AccountFace, BulkBar, BulkButton, ConsoleBanner, ConsoleDialog, ConsolePage, ConsolePlaceholder, FlowButton, FlowChip, FlowIcon, FlowChips, FlowLink, FlowNotice, FlowSwitch, SearchField, SelectBox, StatusTag } from '@yahel/ui';
import type { ConsoleCrumb } from '@yahel/ui';
import { useEffect, useRef, useState } from 'react';
import type { Ref } from 'react';
import { notify } from '../../toast';
import { appsOf, audienceApps } from './audience';
import { AddMembersDialog, DeleteAudienceDialog, EditAudienceDialog, useRefreshAudiences } from './audience-dialogs';
import { AudienceMark, AudienceNote } from './audience-fields';
import { failureOf } from './failures';
import { appWords, audiencesMessages } from './messages';
import { audienceMembersQuery, audienceQuery } from './queries';
import './audiences.css';

const m = audiencesMessages;
const p = audiencesMessages.page;

export interface AudiencePageProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  audienceId: string;
  /** The trail to Target audiences; the audience's name is added to it. */
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
  /** Opens with Add members, as the created screen's first step asks. */
  adding?: boolean;
  onAdded?: () => void;
}

type Kind = 'all' | 'people' | 'groups';
type Open = 'edit' | 'add' | 'delete' | null;

const focusApps = (section: HTMLElement | null) => {
  section?.scrollIntoView({ block: 'start' });
  section?.focus({ preventScroll: true });
};
/** The most addresses the backend removes in one request (`RemoveMembersDto`). */
const REMOVE_LIMIT = 50;
const keyOf = (member: AudienceMember) => `${member.kind}:${member._id}`;
const ofKind = (members: readonly AudienceMember[], kind: Kind) => (kind === 'all' ? members : members.filter((member) => member.kind === (kind === 'people' ? 'user' : 'group')));
const matching = (members: readonly AudienceMember[], search: string) => {
  const q = search.trim().toLowerCase();
  return q ? members.filter((member) => member.name.toLowerCase().includes(q) || member.email.toLowerCase().includes(q)) : members;
};

/** One target audience: who is in it, where it is suggested, and its name. */
export function AudiencePage({ session, tenantId, organisation, slot, audienceId, crumbs, crumbsLabel, adding, onAdded }: AudiencePageProps) {
  const audience = useQuery(audienceQuery(session, tenantId, audienceId));
  const listHref = `/u/${slot}/audiences`;
  const back = { href: listHref, label: m.back };

  if (!audience.data) {
    const gone = isApiError(audience.error) && audience.error.status === 404;
    return (
      <ConsolePage back={back} crumbs={crumbs} crumbsLabel={crumbsLabel} title={gone ? p.gone : m.title}>
        {audience.isPending ? (
          <div role="status" aria-label={p.loading} className="ws-skeleton console__placeholder" />
        ) : gone ? (
          <ConsolePlaceholder
            icon="target"
            title={p.gone}
            action={
              <FlowLink href={listHref} variant="quiet">
                {p.toList}
              </FlowLink>
            }
          >
            {p.goneBody}
          </ConsolePlaceholder>
        ) : (
          <FlowNotice tone="danger" actions={<FlowButton onPress={() => void audience.refetch()}>{m.tryAgain}</FlowButton>}>
            {p.failed}
          </FlowNotice>
        )}
      </ConsolePage>
    );
  }

  return <AudienceLoaded session={session} tenantId={tenantId} organisation={organisation} slot={slot} audience={audience.data} crumbs={crumbs} crumbsLabel={crumbsLabel} back={back} adding={adding} onAdded={onAdded} />;
}

interface LoadedProps extends Omit<AudiencePageProps, 'audienceId'> {
  audience: TargetAudience;
  back: { href: string; label: string };
}

function AudienceLoaded({ session, tenantId, organisation, slot, audience, crumbs, crumbsLabel, back, adding, onAdded }: LoadedProps) {
  const navigate = useNavigate();
  const members = useQuery({ ...audienceMembersQuery(session, tenantId, audience._id), enabled: !audience.isDefault });
  const [open, setOpen] = useState<Open>(adding && !audience.isDefault ? 'add' : null);
  const appsRef = useRef<HTMLElement>(null);
  const all = members.data ?? [];
  const apps = appsOf(audience);
  const close = () => {
    if (open === 'add') onAdded?.();
    setOpen(null);
  };
  const showApps = () => {
    setOpen(null);
    // After the dialog has gone and handed focus back to its button, which it does a frame after closing.
    requestAnimationFrame(() => requestAnimationFrame(() => focusApps(appsRef.current)));
  };
  // Arriving at #apps (from the created screen, or from a refused delete on the list) shows Where it's suggested.
  useEffect(() => {
    if (window.location.hash === '#apps') focusApps(appsRef.current);
  }, []);

  return (
    <ConsolePage
      back={back}
      crumbs={[...crumbs, { label: audience.name }]}
      crumbsLabel={crumbsLabel}
      headCard
      leading={<AudienceMark size="large" />}
      title={audience.name}
      lede={
        <>
          <span className="aud-head__about">{audience.description || (audience.isDefault ? '' : m.noDescription)}</span>
          <span className="aud-head__count">{m.members(audience.memberCount)}</span>
        </>
      }
      headExtra={
        audience.isDefault ? undefined : (
          <div className="aud-head__actions" role="toolbar" aria-label={p.actions}>
            <FlowButton variant="primary" size="small" icon="person-add" onPress={() => setOpen('add')}>
              {p.addMembers}
            </FlowButton>
            <FlowButton variant="quiet" size="small" icon="pencil" onPress={() => setOpen('edit')}>
              {m.editDetails}
            </FlowButton>
            <FlowButton variant="destructive" size="small" icon="trash" onPress={() => setOpen('delete')}>
              {m.delete}
            </FlowButton>
          </div>
        )
      }
    >
      {audience.isDefault ? (
        <ConsoleBanner tone="info" icon="lock" title={m.managed}>
          {m.errors.protected}
        </ConsoleBanner>
      ) : (
        <>
          {members.data && !all.length ? (
            <ConsoleBanner tone="warning" icon="warning" title={p.noMembersTitle}>
              {p.noMembersBody}
            </ConsoleBanner>
          ) : null}
          {!apps.length ? (
            <ConsoleBanner tone="warning" icon="warning" title={p.notUsedTitle}>
              {p.notUsedBody}
            </ConsoleBanner>
          ) : null}
          <AppSwitches ref={appsRef} session={session} tenantId={tenantId} organisation={organisation} audience={audience} />
          <Members session={session} tenantId={tenantId} organisation={organisation} slot={slot} audience={audience} members={members} onAdd={() => setOpen('add')} />
        </>
      )}
      {open === 'edit' ? <EditAudienceDialog session={session} tenantId={tenantId} organisation={organisation} audience={audience} onClose={close} /> : null}
      {open === 'add' ? <AddMembersDialog session={session} tenantId={tenantId} organisation={organisation} audience={audience} members={all} onClose={close} /> : null}
      {open === 'delete' ? (
        <DeleteAudienceDialog
          session={session}
          tenantId={tenantId}
          organisation={organisation}
          audience={audience}
          usedIn={apps}
          onClose={close}
          onDeleted={() => void navigate({ to: '/u/$slot/audiences', params: { slot } })}
          onShowApps={showApps}
        />
      ) : null}
    </ConsolePage>
  );
}

interface AppSwitchesProps {
  ref: Ref<HTMLElement>;
  session: AdminSession;
  tenantId: string;
  organisation: string;
  audience: TargetAudience;
}

/** Where the audience is suggested: a switch per app, which takes effect at once. */
function AppSwitches({ ref, session, tenantId, organisation, audience }: AppSwitchesProps) {
  const queryClient = useQueryClient();
  const refresh = useRefreshAudiences(tenantId);
  const turn = useMutation({
    mutationFn: ({ app, on }: { app: TargetAudienceApp; on: boolean }) => session.admin.tenants.audiences.setApp(audience._id, app, on),
    onSuccess: async (saved, { app, on }) => {
      queryClient.setQueryData(audienceQuery(session, tenantId, audience._id).queryKey, saved);
      notify((on ? p.turnedOn : p.turnedOff)(audience.name, appWords[app].name));
      await refresh();
    },
    onError: (error) => notify(failureOf(error, organisation), 'danger'),
  });
  return (
    <section ref={ref} id="apps" tabIndex={-1} className="ws-console-card aud-apps" aria-labelledby="aud-apps-title">
      <h2 id="aud-apps-title" className="ws-console-section-title">
        {p.apps}
      </h2>
      <ul className="aud-apps__list">
        {audienceApps.map((app) => {
          const on = audience.usedIn.includes(app);
          const busy = turn.isPending && turn.variables.app === app;
          return (
            <li key={app} className="aud-app">
              <span className="aud-step__icon" aria-hidden="true">
                <FlowIcon name={app === 'chat' ? 'chat' : 'document'} />
              </span>
              <span className="aud-app__text">
                <span className="aud-app__name">
                  {appWords[app].name}
                  {on ? <StatusTag tone="success">{p.on}</StatusTag> : <StatusTag>{p.off}</StatusTag>}
                </span>
                <span className="aud-app__about">{appWords[app].about}</span>
              </span>
              <FlowSwitch label={p.appSwitch(appWords[app].name)} isSelected={busy ? !on : on} isDisabled={turn.isPending} onChange={(next) => turn.mutate({ app, on: next })} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

interface MembersProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  audience: TargetAudience;
  members: UseQueryResult<AudienceMember[]>;
  onAdd: () => void;
}

/** The audience's people and groups: searched and filtered here, ticked to remove. */
function Members({ session, tenantId, organisation, slot, audience, members, onAdd }: MembersProps) {
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const refresh = useRefreshAudiences(tenantId);
  const all = members.data ?? [];
  const shown = matching(ofKind(all, kind), search);
  const chosen = all.filter((member) => picked.has(keyOf(member)));
  const shownPicked = shown.filter((member) => picked.has(keyOf(member))).length;
  const remove = useMutation({
    // The backend takes up to 50 addresses a request, so a larger selection goes in batches, one after another.
    mutationFn: async () => {
      const emails = chosen.map((member) => member.email);
      let removed = 0;
      for (let start = 0; start < emails.length; start += REMOVE_LIMIT) removed += (await session.admin.tenants.audiences.members.remove(audience._id, emails.slice(start, start + REMOVE_LIMIT))).removed.length;
      return removed;
    },
    onSuccess: async (removed) => {
      setPicked(new Set());
      setConfirming(false);
      await refresh();
      notify(p.removed(removed, audience.name));
    },
    onError: async (error) => {
      setConfirming(false);
      await refresh();
      notify(failureOf(error, organisation), 'danger');
    },
  });
  const [confirming, setConfirming] = useState(false);
  const pick = (member: AudienceMember, on: boolean) =>
    setPicked((before) => {
      const next = new Set(before);
      if (on) next.add(keyOf(member));
      else next.delete(keyOf(member));
      return next;
    });
  const pickAll = (on: boolean) => setPicked(on ? new Set([...picked, ...shown.map(keyOf)]) : new Set([...picked].filter((key) => !shown.some((member) => keyOf(member) === key))));

  return (
    <section className="ws-console-card aud-members" aria-labelledby="aud-members-title">
      <div className="ws-console-card__head">
        <h2 id="aud-members-title" className="ws-console-section-title">
          {p.membersTitle} {members.data ? <span className="aud-members__count">{all.length}</span> : null}
        </h2>
        {all.length ? (
          <FlowButton variant="quiet" size="small" icon="plus" onPress={onAdd}>
            {p.addMembers}
          </FlowButton>
        ) : null}
      </div>
      {all.some((member) => member.kind === 'group') ? <AudienceNote tone="info">{p.groupsChange}</AudienceNote> : null}
      {!members.data && members.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void members.refetch()}>{m.tryAgain}</FlowButton>}>
          {p.membersFailed}
        </FlowNotice>
      ) : !members.data ? (
        <div role="status" aria-label={p.loadingMembers} className="ws-skeleton aud-members__loading" />
      ) : !all.length ? (
        <div className="aud-empty">
          <AudienceMark size="medium" />
          <span className="aud-empty__title">{p.noMembersTitle}</span>
          <span className="aud-empty__body">{p.emptyBody(organisation)}</span>
          <FlowButton variant="primary" size="small" icon="person-add" onPress={onAdd}>
            {p.addMembers}
          </FlowButton>
        </div>
      ) : (
        <>
          <div className="aud-tools">
            <span className="aud-tools__search">
              <SearchField label={p.search} placeholder={p.search} value={search} onChange={setSearch} />
            </span>
            <FlowChips label={p.filter} isLabelHidden value={kind} onChange={setKind} layout="filter">
              {(['all', 'people', 'groups'] as const).map((one) => (
                <FlowChip key={one} value={one} badge={String(ofKind(all, one).length)}>
                  {p[one]}
                </FlowChip>
              ))}
            </FlowChips>
          </div>
          <div className="aud-mlist">
            {chosen.length ? (
              <BulkBar label={p.selection} count={p.selected(chosen.length)} clearLabel={p.clear} onClear={() => setPicked(new Set())}>
                <BulkButton icon="trash" tone="danger" onPress={() => setConfirming(true)} isDisabled={remove.isPending}>
                  {p.removeSelected}
                </BulkButton>
              </BulkBar>
            ) : null}
            <div role="table" aria-label={p.membersTitle} className="aud-mtable">
              <div role="rowgroup">
                <div role="row" className="aud-mrow aud-mrow--head">
                  <span role="columnheader" className="aud-mrow__select">
                    <SelectBox label={p.selectAll} isSelected={shown.length > 0 && shownPicked === shown.length} isIndeterminate={shownPicked > 0 && shownPicked < shown.length} onChange={pickAll} isDisabled={!shown.length} />
                  </span>
                  <span role="columnheader">{p.member}</span>
                  <span role="columnheader" data-col="type">
                    {p.type}
                  </span>
                </div>
              </div>
              <div role="rowgroup">
                {shown.map((member) => (
                  <div key={keyOf(member)} role="row" className="aud-mrow" data-picked={picked.has(keyOf(member)) || undefined}>
                    <span role="cell" className="aud-mrow__select">
                      <SelectBox label={p.select(member.name)} isSelected={picked.has(keyOf(member))} onChange={(on) => pick(member, on)} />
                    </span>
                    <span role="cell" className="aud-mrow__who">
                      {member.kind === 'group' ? (
                        <span className="ws-console-picker__group aud-mrow__group" aria-hidden="true">
                          <FlowIcon name="people" />
                        </span>
                      ) : <AccountFace name={member.name} email={member.email} avatarUrl={member.photoUrl} size="small" toneKey={member._id} />}
                      <span className="aud-mrow__text" data-sensitive="">
                        {member.kind === 'group' ? (
                          <Link className="aud-mrow__name aud-row__link" to="/u/$slot/groups/$groupId" params={{ slot, groupId: member._id }}>
                            {member.name}
                          </Link>
                        ) : (
                          <span className="aud-mrow__name">{member.name || member.email}</span>
                        )}
                        <span className="aud-mrow__email">{member.email}</span>
                      </span>
                    </span>
                    <span role="cell" data-col="type">
                      <StatusTag>{member.kind === 'group' ? p.group : p.person}</StatusTag>
                    </span>
                  </div>
                ))}
              </div>
            </div>
            {!shown.length ? <p className="aud-mlist__none">{search.trim() ? p.noMatch(search.trim()) : p.noneOfKind}</p> : null}
          </div>
        </>
      )}
      {confirming ? (
        <ConsoleDialog
          isOpen
          onOpenChange={(open) => (open || remove.isPending ? undefined : setConfirming(false))}
          icon="trash"
          tone="danger"
          title={p.removeTitle(chosen.length, audience.name)}
          closeLabel={m.close}
          actions={
            <>
              <FlowButton variant="quiet" onPress={() => setConfirming(false)} isDisabled={remove.isPending}>
                {m.cancel}
              </FlowButton>
              <FlowButton variant="danger" onPress={() => remove.mutate()} isPending={remove.isPending} pendingLabel={p.removing}>
                {p.removeConfirm}
              </FlowButton>
            </>
          }
        >
          <p>{p.removeBody(audience.name)}</p>
        </ConsoleDialog>
      ) : null}
    </section>
  );
}
