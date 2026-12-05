import { useMutation, useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { MemberAlias, Page, UpdateMemberBody } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { Choice, ChoiceGroup, ConsolePanel, FlowButton, FlowCheckbox, FlowIcon, FlowNotice, FlowSuggestions, FlowTextField, SearchField, UnitTree } from '@yahel/ui';
import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { notify } from '../../toast';
import { actionMessages as m, roleWords as r, userMessages as u, usersMessages } from './messages';
import { movingOf } from './people';
import type { Person } from './people';
import { groupsQuery } from './queries';
import { failureOf, useRefreshUsers } from './user-actions';
import type { useMemberChange } from './user-actions';
import { MovePeople } from '../../shared/move-people';
import { movableUnits, treeOf, unitOf } from '../../shared/units';
import type { Unit } from '../../shared/units';

type Run = ReturnType<typeof useMemberChange>;

interface PanelProps {
  isOpen: boolean;
  onClose: () => void;
  name: string;
  person: Person;
}

const closeUnlessBusy = (run: Run | null, onClose: () => void) => (open: boolean) => (open || run?.isPending ? undefined : onClose());

const Actions = ({ onClose, run, label, isDisabled, onSave }: { onClose: () => void; run: Run | null; label: string; isDisabled?: boolean; onSave?: () => void }) => (
  <>
    <FlowButton variant="quiet" onPress={onClose} isDisabled={run?.isPending}>
      {m.cancel}
    </FlowButton>
    <FlowButton variant="primary" isDisabled={isDisabled} isPending={run?.isPending} pendingLabel={m.working} onPress={onSave}>
      {label}
    </FlowButton>
  </>
);

const localOf = (address: string | null) => (address ? (address.split('@')[0] ?? '') : '');
const domainOf = (address: string | null) => (address ? (address.split('@')[1] ?? '') : '');
const trimmed = (value: string) => value.trim() || null;

interface EditContext {
  session: AdminSession;
  tenantId: string;
  organisation: string;
}

/** Name, address and the profile details people see. The address change keeps the old one as an alias. */
export function EditPanel({ isOpen, onClose, name, person, session, tenantId, organisation }: PanelProps & EditContext) {
  const e = m.edit;
  const api = session.admin.tenants.members;
  const refresh = useRefreshUsers(tenantId);
  const { member } = person;
  const { contact, employee } = member.profile;
  const known = member.person;
  const [firstName = '', ...rest] = (person.name ?? '').split(' ');
  const was = {
    first: known?.firstName ?? firstName,
    last: known?.lastName ?? rest.join(' '),
    username: localOf(person.email),
    phone: contact.phone ?? '',
    email: contact.email ?? '',
    jobTitle: employee.jobTitle ?? '',
    department: employee.department ?? '',
  };
  const domain = domainOf(person.email);
  const [form, setForm] = useState(was);
  const [firstError, setFirstError] = useState<string | null>(null);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<readonly string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const set = (field: keyof typeof was) => (value: string) => {
    setForm((now) => ({ ...now, [field]: value }));
    if (field === 'first') setFirstError(null);
    if (field === 'username') {
      setAddressError(null);
      setSuggestions([]);
    }
    setNotice(null);
  };
  const username = form.username.trim().toLowerCase();
  const addressChanged = !!person.email && username !== was.username;
  const changed = (field: keyof typeof was) => form[field].trim() !== was[field];
  const contactChange = stripUnchanged({ email: changed('email') ? trimmed(form.email) : undefined, phone: changed('phone') ? trimmed(form.phone) : undefined });
  const employeeChange = stripUnchanged({ jobTitle: changed('jobTitle') ? trimmed(form.jobTitle) : undefined, department: changed('department') ? trimmed(form.department) : undefined });
  const profile = stripUnchanged({ contact: contactChange, employee: employeeChange });
  const body: UpdateMemberBody = stripUnchanged({ firstName: changed('first') ? form.first.trim() : undefined, lastName: changed('last') ? trimmed(form.last) : undefined, profile }) ?? {};
  const dirty = addressChanged || Object.keys(body).length > 0;

  const save = useMutation({
    mutationFn: async () => {
      const moved = addressChanged ? await api.changePrimaryAddress(member._id, { username, domain }) : null;
      try {
        if (Object.keys(body).length) await api.update(member._id, body);
      } catch (error) {
        // The address has already changed: say so, rather than that nothing was saved.
        if (moved) throw new HalfSaved(moved.email, error);
        throw error;
      }
      return moved;
    },
    onSuccess: async (moved) => {
      onClose();
      notify((moved?.previousEmailKeptAsAlias ? e.savedAlias(moved.previousEmailKeptAsAlias) : e.saved) + (moved?.signInDetailsResent ? e.resent(name) : ''));
      await refresh();
    },
    onError: async (failure) => {
      const error = failure instanceof HalfSaved ? failure.cause : failure;
      const code = isApiError(error) ? error.code : null;
      if (failure instanceof HalfSaved) setNotice(e.halfSaved(failure.address));
      else if (code === 'ADDRESS_UNAVAILABLE') {
        setAddressError(e.taken(`${username}@${domain}`));
        setSuggestions(isApiError(error) ? (error.suggestions ?? []) : []);
      } else if (code === 'DOMAIN_NOT_VERIFIED') setAddressError(e.domainNotVerified);
      else if (code === 'MEMBER_SELF_ACTION_FORBIDDEN' && addressChanged) setAddressError(e.selfAddress);
      else if (code === 'MEMBER_OWNER_PROTECTED' && addressChanged) setAddressError(e.ownerAddress);
      else if (code === 'MEMBER_OWNER_PROTECTED') setNotice(e.ownerDetails);
      else if (code === 'MEMBER_NOT_MANAGED') setNotice(e.notManaged(name.charAt(0).toUpperCase() + name.slice(1), organisation));
      else if (code === 'VALIDATION_ERROR') setNotice(e.check);
      else setNotice(failureOf(error));
      await refresh();
    },
  });
  const submit = () => {
    if (save.isPending) return;
    if (!form.first.trim() && was.first) return setFirstError(e.needFirst);
    if (addressChanged && !/^[a-z0-9]+(\.[a-z0-9]+)*$/.test(username)) return setAddressError(e.badUsername);
    save.mutate();
  };

  return (
    <ConsolePanel
      isOpen={isOpen}
      onOpenChange={(open) => (open || save.isPending ? undefined : onClose())}
      title={e.title(name)}
      lede={e.lede}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={save.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="primary" isDisabled={!dirty} isPending={save.isPending} pendingLabel={m.working} onPress={submit}>
            {addressChanged ? e.saveAndChange : m.save}
          </FlowButton>
        </>
      }
    >
      {notice ? <FlowNotice tone="danger">{notice}</FlowNotice> : null}
      <div className="ws-flow-step__row">
        <FlowTextField label={e.first} value={form.first} onChange={set('first')} error={firstError ?? undefined} autoComplete="off" />
        <FlowTextField label={e.last} value={form.last} onChange={set('last')} autoComplete="off" />
      </div>
      <FlowTextField label={e.address} value={form.username} onChange={set('username')} suffix={domain ? `@${domain}` : undefined} error={addressError ?? undefined} isDisabled={!person.email} autoComplete="off" spellCheck="false" />
      {suggestions.length ? (
        <FlowSuggestions label={e.alsoFree}>
          {suggestions.map((address) => (
            <FlowButton key={address} variant="chip" aria-label={e.useSuggestion(address)} onPress={() => set('username')(localOf(address))}>
              {address}
            </FlowButton>
          ))}
        </FlowSuggestions>
      ) : null}
      {addressChanged && person.email ? (
        <FlowNotice tone="info" title={e.addressChange}>
          {e.keepsWorking(person.email)}
        </FlowNotice>
      ) : null}
      <FlowTextField label={e.phone} labelNote={e.optional} value={form.phone} onChange={set('phone')} type="tel" autoComplete="off" />
      <div className="ws-flow-step__row">
        <FlowTextField label={e.jobTitle} labelNote={e.optional} value={form.jobTitle} onChange={set('jobTitle')} autoComplete="off" />
        <FlowTextField label={e.department} labelNote={e.optional} value={form.department} onChange={set('department')} autoComplete="off" />
      </div>
      <FlowTextField label={e.personalEmail} labelNote={e.optional} value={form.email} onChange={set('email')} type="email" autoComplete="off" />
    </ConsolePanel>
  );
}

/** The address changed, but the details sent after it were refused. */
class HalfSaved extends Error {
  constructor(
    readonly address: string,
    override readonly cause: unknown,
  ) {
    super('The address changed; the other details were not saved.');
  }
}

/** Only the fields that are set, or `undefined` when none is: what was not changed is not sent. */
function stripUnchanged<T extends Record<string, unknown>>(fields: T): { [K in keyof T]?: Exclude<T[K], undefined> } | undefined {
  const kept = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
  return Object.keys(kept).length ? (kept as { [K in keyof T]?: Exclude<T[K], undefined> }) : undefined;
}

/** Moving someone to another unit: they pick it from the tree, then see what changes before anything moves. */
export function UnitPanel({ isOpen, onClose, name, person, units, everyone, run }: PanelProps & { units: readonly Unit[]; everyone: readonly Person[]; run: Run }) {
  const now = unitOf(person.member, units);
  const [picked, setPicked] = useState(now?._id ?? '');
  const [confirming, setConfirming] = useState(false);
  const target = movableUnits(units).find((unit) => unit._id === picked && unit._id !== now?._id);
  const moving = movingOf(person);
  return (
    <>
      <ConsolePanel
        isOpen={isOpen}
        onOpenChange={closeUnlessBusy(run, onClose)}
        title={m.unit.title(name)}
        lede={m.unit.lede}
        closeLabel={m.close}
        actions={<Actions onClose={onClose} run={run} label={target ? m.unit.move(target.name) : m.unit.moveNothing} isDisabled={!target} onSave={() => setConfirming(true)} />}
      >
        <UnitTree
          label={usersMessages.units.tree}
          units={treeOf(units, everyone.map((one) => one.member), m.unit.guestsOnly).map((unit) => ({ ...unit, count: undefined }))}
          mode="one"
          selected={[picked]}
          onChange={([id]) => setPicked(units.some((unit) => unit._id === id && !unit.isGuest) ? id! : picked)}
          toggleLabel={usersMessages.units.toggle}
          note={(unit) => (unit.id === now?._id ? <span className="user-now">{m.unit.now}</span> : null)}
        />
        {target ? <FlowNotice tone="info">{m.unit.note(name)}</FlowNotice> : null}
      </ConsolePanel>
      {target && now ? (
        <MovePeople
          isOpen={confirming}
          people={[moving]}
          from={[now]}
          to={target}
          units={units}
          isPending={run.isPending}
          onConfirm={() => {
            if (!run.isPending) run.mutate({ kind: 'unit', unit: target, person: moving });
          }}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </>
  );
}

/** The admin role: no role or super admin today; the narrower roles are shown as coming later. */
export function RolePanel({ isOpen, onClose, name, person, organisation, lock, run }: PanelProps & { organisation: string; lock: string | null; run: Run }) {
  const current = person.member.role === 'ADMIN' ? 'ADMIN' : 'MEMBER';
  const [role, setRole] = useState<'ADMIN' | 'MEMBER'>(current);
  const laterId = useId();
  return (
    <ConsolePanel
      isOpen={isOpen}
      onOpenChange={closeUnlessBusy(run, onClose)}
      title={m.role.title(name)}
      lede={m.role.lede}
      closeLabel={m.close}
      actions={<Actions onClose={onClose} run={run} label={m.role.saveRole} isDisabled={!!lock || role === current} onSave={() => run.mutate({ kind: 'role', role, roleName: r[role].name })} />}
    >
      {lock ? <FlowNotice tone="info">{lock}</FlowNotice> : null}
      <ChoiceGroup label={m.role.label} value={role} onChange={setRole} isDisabled={!!lock || person.member.role === 'OWNER' || person.member.role === 'GUEST'}>
        <Choice value="MEMBER" detail={r.MEMBER.about}>
          {r.MEMBER.name}
        </Choice>
        <Choice value="ADMIN" detail={r.ADMIN.about(organisation)}>
          {r.ADMIN.name}
        </Choice>
        {([['helpDesk', r.helpDesk], ['userAdmin', r.userAdmin], ['groupsAdmin', r.groupsAdmin]] as const).map(([id, one]) => (
          <Choice key={id} value={id} detail={one.about} isDisabled describedBy={laterId}>
            {one.name}
          </Choice>
        ))}
      </ChoiceGroup>
      <span id={laterId} className="ws-console-hidden">
        {r.narrowLater}
      </span>
    </ConsolePanel>
  );
}

/** A person's addresses: the primary they sign in with, and up to 30 aliases that deliver to the same inbox. */
export function AliasesPanel({ isOpen, onClose, name, person, session, tenantId, aliases }: PanelProps & { session: AdminSession; tenantId: string; aliases: UseQueryResult<Page<MemberAlias>> }) {
  const a = m.aliases;
  const api = session.admin.tenants.members.aliases;
  const refresh = useRefreshUsers(tenantId);
  const id = person.member._id;
  const domain = domainOf(person.email);
  const [alias, setAlias] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<readonly string[]>([]);
  const username = alias.trim().toLowerCase();
  const add = useMutation({
    mutationFn: (body: { username: string; domain: string }) => api.add(id, body),
    onSuccess: async (added) => {
      setAlias('');
      notify(a.added(added.address));
      await refresh();
    },
    onError: (failure, body) => {
      const code = isApiError(failure) ? failure.code : null;
      if (code === 'ADDRESS_UNAVAILABLE') {
        setError(m.edit.taken(`${body.username}@${body.domain}`));
        setSuggestions(isApiError(failure) ? (failure.suggestions ?? []) : []);
      } else if (code === 'ALIAS_LIMIT_REACHED') setError(a.limit);
      else if (code === 'DOMAIN_NOT_VERIFIED') setError(m.edit.domainNotVerified);
      else setError(failureOf(failure));
    },
  });
  const remove = useMutation({
    mutationFn: (one: MemberAlias) => api.remove(id, one._id),
    onSuccess: async (_, one) => {
      notify(a.removed(one.address));
      await refresh();
    },
    onError: async (failure) => {
      notify(failureOf(failure), 'danger');
      await refresh();
    },
  });
  const change = (value: string) => {
    setAlias(value);
    setError(null);
    setSuggestions([]);
  };
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (add.isPending) return;
    if (!/^[a-z0-9]+([.-][a-z0-9]+)*$/.test(username)) return setError(a.bad);
    add.mutate({ username, domain });
  };
  const items = aliases.data?.items ?? [];

  return (
    <ConsolePanel isOpen={isOpen} onOpenChange={(open) => (open ? undefined : onClose())} title={a.title(name)} lede={a.lede(name.charAt(0).toUpperCase() + name.slice(1), person.email)} closeLabel={m.close} actions={<FlowButton variant="primary" onPress={onClose}>{m.done}</FlowButton>}>
      <form className="user-alias-add" onSubmit={submit} noValidate>
        <FlowTextField label={a.add} value={alias} onChange={change} suffix={domain ? `@${domain}` : undefined} error={error ?? undefined} isDisabled={!domain} autoComplete="off" spellCheck="false" />
        <FlowButton type="submit" variant="primary" isDisabled={!domain || !username} isPending={add.isPending} pendingLabel={m.working}>
          {a.addButton}
        </FlowButton>
      </form>
      {suggestions.length ? (
        <FlowSuggestions label={m.edit.alsoFree}>
          {suggestions.map((address) => (
            <FlowButton key={address} variant="chip" aria-label={m.edit.useSuggestion(address)} onPress={() => change(localOf(address))}>
              {address}
            </FlowButton>
          ))}
        </FlowSuggestions>
      ) : null}
      {aliases.isError ? <FlowNotice tone="danger">{a.failed}</FlowNotice> : aliases.data ? <p className="user-range">{a.count(aliases.data.meta.total)}</p> : null}
      <ul className="user-addresses">
        <li>
          <span className="user-addresses__primary">{person.email ?? u.addressUnknown}</span>
          {person.email ? <span className="user-pill">{a.primary}</span> : null}
        </li>
        {items.map((one) => (
          <li key={one._id}>
            <span>{one.address}</span>
            <FlowButton variant="round" aria-label={a.remove(one.address)} onPress={() => remove.mutate(one)} isDisabled={remove.isPending}>
              <FlowIcon name="trash" />
            </FlowButton>
          </li>
        ))}
      </ul>
    </ConsolePanel>
  );
}

/** The organisation's groups; who is in each is not in the API yet, so the boxes cannot be ticked. */
export function GroupsPanel({ isOpen, onClose, name, session, tenantId }: Omit<PanelProps, 'person'> & { session: AdminSession; tenantId: string }) {
  const g = m.groups;
  const groups = useQuery({ ...groupsQuery(session, tenantId), enabled: isOpen });
  const [query, setQuery] = useState('');
  const words = query.trim().toLowerCase();
  const found = (groups.data ?? []).filter((group) => !words || `${group.name} ${group.email}`.toLowerCase().includes(words));
  return (
    <ConsolePanel isOpen={isOpen} onOpenChange={(open) => (open ? undefined : onClose())} title={g.title(name)} lede={g.lede} closeLabel={m.close} actions={<Actions onClose={onClose} run={null} label={m.save} isDisabled />}>
      <FlowNotice tone="info">{g.later}</FlowNotice>
      <SearchField label={g.search} placeholder={g.search} value={query} onChange={setQuery} />
      {groups.isPending ? (
        <div role="status" aria-label={u.groups} className="ws-skeleton console__placeholder" />
      ) : groups.isError ? (
        <FlowNotice tone="danger">{g.failed}</FlowNotice>
      ) : groups.data.length === 0 ? (
        <p className="ws-console-muted">{g.none}</p>
      ) : (
        found.map((group) => (
          <FlowCheckbox key={group._id} isSelected={false} isDisabled onChange={() => undefined}>
            <span className="ws-console-person__text user-group">
              <span>{group.name}</span>
              <span className="ws-console-person__sub">{group.email}</span>
            </span>
          </FlowCheckbox>
        ))
      )}
    </ConsolePanel>
  );
}
