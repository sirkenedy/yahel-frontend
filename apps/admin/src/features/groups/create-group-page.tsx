import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { isApiError } from '@yahel/api-client';
import type { GroupAccessType, WorkspaceGroup, WorkspaceMember } from '@yahel/api-client';
import { ConsolePage, FlowButton, FlowCheckbox, FlowIcon, FlowLink, FlowNotice, FlowSelect, FlowTextField, PeoplePicker } from '@yahel/ui';
import type { PeoplePickerOption } from '@yahel/ui';
import { useRef, useState } from 'react';
import { useStore } from 'zustand';
import { presetOf } from './access';
import type { AccessBundle } from './access';
import { AccessEditor, plainWords, Ticks } from './access-editor';
import { failureOf } from './feedback';
import { GroupTile } from './group-tile';
import { groupsMessages as m } from './messages';
import type { GroupsPageProps } from './page-props';
import { domainsQuery, peopleSearchQuery, useRefreshGroups } from './queries';
import { useDebouncedValue } from './use-debounced-value';
import './groups.css';

const LOCAL_PART = /^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/i;
const NAME_MAX = 100;
const LOCAL_MAX = 64;
const DESCRIPTION_MAX = 500;
const PAUSE = 400;

interface Problems {
  name?: string;
  address?: string;
  description?: string;
}

/** The checks the form makes before going on; the server decides again when the group is created. */
export function detailsProblems(details: { name: string; local: string; description: string }): Problems {
  const problems: Problems = {};
  const name = details.name.trim();
  const local = details.local.trim();
  if (!name) problems.name = m.create.errors.name;
  else if (name.length > NAME_MAX) problems.name = m.create.errors.nameLong;
  if (!local) problems.address = m.create.errors.address;
  else if (local.length > LOCAL_MAX) problems.address = m.create.errors.addressLong;
  else if (!LOCAL_PART.test(local)) problems.address = m.create.errors.addressShape;
  if (details.description.trim().length > DESCRIPTION_MAX) problems.description = m.create.errors.description;
  return problems;
}

const optionOf = (member: WorkspaceMember): PeoplePickerOption => ({ id: member._id, name: member.person?.displayName || member.person?.email || '', detail: member.person?.email ?? undefined, kind: 'person' });

/** Creating a group in two steps: its details, then its access; then what to do next. */
export function CreateGroupPage({ session, tenantId, organisation, slot, crumbs, crumbsLabel }: GroupsPageProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refresh = useRefreshGroups(tenantId);
  const me = useStore(session.store, (state) => state.profile);
  const domains = useQuery(domainsQuery(session, tenantId));
  const verified = (domains.data ?? []).filter((domain) => domain.status === 'verified').sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [local, setLocal] = useState('');
  const [picked, setPicked] = useState('');
  const [description, setDescription] = useState('');
  const [owners, setOwners] = useState<PeoplePickerOption[]>([]);
  const [ownerQuery, setOwnerQuery] = useState('');
  const [security, setSecurity] = useState(false);
  const [bundle, setBundle] = useState<AccessBundle>(() => presetOf('public'));
  const [problems, setProblems] = useState<Problems>({});
  const [created, setCreated] = useState<{ group: WorkspaceGroup; owners: number; type: GroupAccessType } | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);

  const domain = verified.some((one) => one.domain === picked) ? picked : (verified[0]?.domain ?? '');
  const address = local.trim() ? `${local.trim().toLowerCase()}@${domain}` : '';
  const checkFor = useDebouncedValue(LOCAL_PART.test(local.trim()) && domain ? { local: local.trim().toLowerCase(), domain } : null, PAUSE);
  // Type-ahead: a newer address replaces the older one, so the check takes React Query's signal.
  const availability = useQuery({
    queryKey: ['groups', tenantId, 'email-availability', checkFor],
    queryFn: ({ signal }) => session.admin.tenants.groups.emailAvailability(checkFor!, signal),
    enabled: checkFor !== null,
  });
  const taken = availability.data && checkFor?.local === local.trim().toLowerCase() && checkFor.domain === domain && !availability.data.available ? (availability.data.reason === 'domain_not_verified' ? m.create.errors.domain : m.create.errors.taken(address)) : undefined;

  const search = useDebouncedValue(ownerQuery.trim(), 250);
  const people = useQuery(peopleSearchQuery(session, tenantId, search, { type: 'internal' }));
  const ownerOptions = search ? (people.data?.items ?? []).filter((member) => member.status !== 'suspended').map(optionOf) : [];

  const addMe = async () => {
    if (!me) return;
    const answer = await queryClient.fetchQuery(peopleSearchQuery(session, tenantId, me.email, { type: 'internal' }));
    const mine = answer.items.find((member) => member.globalIdentityId === me.globalId || member.person?.email === me.email);
    if (mine && !owners.some((one) => one.id === mine._id)) setOwners([...owners, optionOf(mine)]);
  };

  const create = useMutation({
    mutationFn: () =>
      session.admin.tenants.groups.create({
        name: name.trim(),
        emailLocalPart: local.trim().toLowerCase(),
        emailDomain: domain,
        description: description.trim() || undefined,
        labels: security ? ['mailing', 'security'] : ['mailing'],
        owners: owners.map((one) => one.id),
        ...bundle,
        allowExternalMembers: security ? false : bundle.allowExternalMembers,
        allowUserInviteExternal: security ? false : bundle.allowUserInviteExternal,
      }),
    onSuccess: async (group) => {
      setCreated({ group, owners: owners.length, type: group.accessType });
      await refresh();
    },
    onError: (error) => {
      if (!isApiError(error)) return;
      const back = error.code === 'DUPLICATE_RECORD' ? m.create.errors.takenByGroup(address) : error.code === 'ADDRESS_UNAVAILABLE' ? m.create.errors.taken(address) : error.code === 'DOMAIN_NOT_VERIFIED' ? m.create.errors.domain : null;
      if (back) {
        setProblems({ address: back });
        setStep(1);
        requestAnimationFrame(() => addressRef.current?.focus());
      }
    },
  });

  const startAgain = () => {
    setCreated(null);
    setStep(1);
    setName('');
    setLocal('');
    setDescription('');
    setOwners([]);
    setOwnerQuery('');
    setSecurity(false);
    setBundle(presetOf('public'));
    setProblems({});
    create.reset();
    window.scrollTo(0, 0);
  };

  const next = () => {
    const found = detailsProblems({ name, local, description });
    if (!found.address && taken) found.address = taken;
    setProblems(found);
    if (found.name) return nameRef.current?.focus();
    if (found.address) return addressRef.current?.focus();
    if (found.description) return;
    setStep(2);
    window.scrollTo(0, 0);
  };

  const pageCrumbs = [...crumbs, { label: m.list.create }];
  const back = { href: `/u/${slot}/groups`, label: m.back };

  if (created) {
    const { group } = created;
    const href = `/u/${slot}/groups/${group._id}`;
    return (
      <ConsolePage wide crumbs={pageCrumbs} crumbsLabel={crumbsLabel} back={back} title={m.create.ready(group.name)} lede={group.email} leading={<span className="groups-done-mark" aria-hidden="true"><FlowIcon name="check" /></span>}>
        <div className="groups-done">
          <section className="groups-card">
            <Ticks items={[m.create.done.created, m.create.done.access(m.type[created.type]), m.create.done.owners(created.owners)]} />
            <p className="groups-card__sub">{group.email}</p>
          </section>
          <section className="groups-card" aria-labelledby="groups-next">
            <h2 id="groups-next" className="groups-section__title">
              {m.create.done.next}
            </h2>
            <ul className="groups-next">
              {[
                { href: `${href}?tab=members&dialog=add`, icon: 'person-add' as const, title: m.create.done.add(group.name), detail: m.create.done.addDetail },
                { href, icon: 'people-outline' as const, title: m.create.done.open(group.name), detail: m.create.done.openDetail },
                { href: `/u/${slot}/groups/create`, icon: 'plus' as const, title: m.create.done.another, detail: m.create.done.anotherDetail, reset: true },
              ].map((link) => (
                <li key={link.title}>
                  <a
                    className="groups-next__link"
                    href={link.href}
                    onClick={(event) => {
                      event.preventDefault();
                      if (link.reset) startAgain();
                      else void navigate({ href: link.href });
                    }}
                  >
                    <GroupTile icon={link.icon} />
                    <span className="groups-next__text">
                      <span className="groups-next__title">{link.title}</span>
                      <span className="groups-next__detail">{link.detail}</span>
                    </span>
                    <FlowIcon name="forward" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
          <div className="groups-actions" data-end>
            <FlowButton variant="primary" onPress={() => void navigate({ to: '/u/$slot/groups', params: { slot }, search: { fresh: group._id } })}>
              {m.create.done.done}
            </FlowButton>
          </div>
        </div>
      </ConsolePage>
    );
  }

  const steps = (
    <ol className="groups-steps" aria-label={m.create.steps}>
      {[m.create.details, m.create.access].map((label, index) => {
        const state = index + 1 < step ? 'done' : index + 1 === step ? 'now' : 'later';
        return (
          <li key={label} data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
            <span className="groups-steps__dot" aria-hidden="true">
              {state === 'done' ? <FlowIcon name="check" /> : index + 1}
            </span>
            <span>{label}</span>
          </li>
        );
      })}
    </ol>
  );

  return (
    <ConsolePage wide crumbs={pageCrumbs} crumbsLabel={crumbsLabel} back={back} title={m.createTitle} lede={m.create.lede} ledeLook="prose">
      {steps}
      {step === 1 ? (
        <form
          className="groups-create"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            next();
          }}
        >
          <div className="groups-card">
            {domains.isSuccess && !verified.length ? (
              <FlowNotice tone="warning" actions={<FlowLink variant="link" href={`/u/${slot}/domains`}>{m.create.domains}</FlowLink>}>
                {m.create.noDomain}
              </FlowNotice>
            ) : null}
            <div className="groups-create__pair">
              <FlowTextField
                label={m.create.name}
                help={m.create.nameHelp}
                value={name}
                inputRef={nameRef}
                error={problems.name}
                onChange={(value) => {
                  setName(value);
                  setProblems({ ...problems, name: undefined });
                }}
              />
              <div className="groups-address">
                <FlowTextField
                  label={m.create.address}
                  help={address ? m.create.addressHelp(address) : m.create.addressHelpEmpty}
                  value={local}
                  inputRef={addressRef}
                  error={problems.address ?? taken}
                  suffix={verified.length === 1 ? `@${domain}` : undefined}
                  spellCheck="false"
                  onChange={(value) => {
                    setLocal(value);
                    setProblems({ ...problems, address: undefined });
                  }}
                />
                {verified.length > 1 ? (
                  <FlowSelect label={m.create.domain} value={domain} onChange={setPicked}>
                    {verified.map((one) => (
                      <option key={one._id} value={one.domain}>
                        @{one.domain}
                      </option>
                    ))}
                  </FlowSelect>
                ) : null}
              </div>
            </div>
            <FlowTextField label={m.create.description} labelNote={m.create.optional} value={description} error={problems.description} onChange={setDescription} />
            <div className="groups-owners">
              <span className="groups-owners__add">
                <FlowButton variant="link" onPress={() => void addMe()} isDisabled={!me}>
                  {m.create.addMe}
                </FlowButton>
              </span>
              <PeoplePicker
                label={`${m.create.owners} · ${m.create.optional}`}
                placeholder={m.create.ownersPlaceholder}
                query={ownerQuery}
                onQueryChange={setOwnerQuery}
                options={ownerOptions}
                isLoading={Boolean(search) && people.isFetching}
                selected={owners}
                onChange={setOwners}
                chosenLabel={m.create.ownersChosen}
                listLabel={m.create.ownersList}
                removeLabel={m.create.removeOwner}
                groupTag={m.create.groupTag}
                emptyText={search ? m.create.noOwnersMatch(search) : m.create.ownersEmpty}
                loadingText={m.create.searching}
              />
            </div>
            <fieldset className="groups-labels">
              <legend className="ws-flow-field__label">{m.create.labels}</legend>
              <div className="groups-label" data-on>
                <FlowCheckbox isSelected isDisabled onChange={() => undefined}>
                  <span className="groups-label__title">
                    <FlowIcon name="envelope" />
                    {m.labels.mailing}
                    <span className="ws-console-tag">{m.labels.alwaysOn}</span>
                  </span>
                  <span className="groups-label__detail">{m.create.mailingDetail}</span>
                </FlowCheckbox>
              </div>
              <div className="groups-label" data-on={security || undefined}>
                <FlowCheckbox isSelected={security} onChange={setSecurity}>
                  <span className="groups-label__title">
                    <FlowIcon name="shield-outline" />
                    {m.labels.security}
                  </span>
                  <span className="groups-label__detail">{m.create.securityDetail}</span>
                </FlowCheckbox>
                {security ? <p className="groups-label__note">{m.create.securityNote}</p> : null}
              </div>
            </fieldset>
          </div>
          <div className="groups-actions">
            <FlowLink variant="quiet" href={`/u/${slot}/groups`}>
              {m.cancel}
            </FlowLink>
            <FlowButton variant="primary" type="submit" isDisabled={domains.isSuccess && !verified.length}>
              {m.create.next}
            </FlowButton>
          </div>
        </form>
      ) : (
        <div className="groups-create">
          <div className="groups-card">
            <div className="groups-type" data-head>
              <GroupTile />
              <span className="groups-type__text">
                <span className="groups-type__name">{name.trim()}</span>
                <span className="groups-type__detail">{address}</span>
              </span>
            </div>
            <div className="groups-access-layout">
              <AccessEditor bundle={bundle} organisation={organisation} isSecurity={security} onChange={setBundle} />
              <aside className="groups-plain" aria-label={m.access.plainTitle}>
                <p className="groups-eyebrow">{m.access.plainTitle}</p>
                <Ticks items={plainWords(bundle, organisation, security)} />
              </aside>
            </div>
          </div>
          {create.isError ? <FlowNotice tone="danger">{failureOf(create.error)}</FlowNotice> : null}
          <div className="groups-actions">
            <FlowButton variant="quiet" onPress={() => setStep(1)} isDisabled={create.isPending}>
              {m.create.back}
            </FlowButton>
            <FlowButton variant="primary" isPending={create.isPending} pendingLabel={m.create.creating} onPress={() => create.mutate()}>
              {m.create.create}
            </FlowButton>
          </div>
        </div>
      )}
    </ConsolePage>
  );
}

