import { useMutation, useQuery } from '@tanstack/react-query';
import type { CustomDirectory, CustomDirectoryGroup } from '@yahel/api-client';
import { isApiError } from '@yahel/api-client';
import { FlowButton, FlowIcon } from '@yahel/ui';
import { useEffect, useId, useRef, useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { failureOf } from './failures';
import { directorySettingsMessages } from './messages';
import { securityGroupSearchQuery } from './queries';
import { DIRECTORY_NAME_LIMIT, directoryProblem } from './settings';
import { useDebouncedValue } from './use-debounced-value';

const m = directorySettingsMessages.form;

export interface DirectoryDraft {
  /** The directory being edited; `null` for a new one. */
  id: string | null;
  name: string;
  groups: CustomDirectoryGroup[];
}

/**
 * A new or edited custom directory, in place on the page: a name of at most 30 characters, new in the organisation,
 * and one or more security groups. Problems show one at a time, in order. Editing a directory units use says so.
 */
export function DirectoryForm({ session, tenantId, start, directories, onCancel, onSaved }: { session: AdminSession; tenantId: string; start: DirectoryDraft; directories: readonly CustomDirectory[]; onCancel: () => void; onSaved: (directory: CustomDirectory) => void }) {
  const id = useId();
  const [form, setForm] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query.trim(), 250);
  const found = useQuery(securityGroupSearchQuery(session, tenantId, search));
  const results = query.trim() && found.data ? found.data.filter((group) => !form.groups.some((one) => one._id === group._id)) : [];
  const nameField = useRef<HTMLInputElement>(null);
  const groupsField = useRef<HTMLInputElement>(null);
  /** Which field a problem is about: the name, the groups, or neither (a refusal from the server). */
  const at = problem === m.nameMissing || problem === m.nameTaken ? 'name' : problem === m.groupsMissing ? 'groups' : problem ? 'form' : null;
  const [focusOn, setFocusOn] = useState(0);
  useEffect(() => {
    if (!focusOn) return;
    if (at === 'name') nameField.current?.focus();
    if (at === 'groups') groupsField.current?.focus();
  }, [focusOn, at]);
  const problemLine = (where: 'name' | 'groups' | 'form') =>
    at === where && problem ? (
      <p id={`${id}e`} className="ds-form__problem" role="alert">
        <FlowIcon name="alert" />
        {problem}
      </p>
    ) : null;
  const editing = form.id ? (directories.find((one) => one._id === form.id) ?? null) : null;
  const save = useMutation({
    mutationFn: (draft: DirectoryDraft) => {
      const body = { name: draft.name.trim(), groupIds: draft.groups.map((group) => group._id) };
      return draft.id ? session.admin.tenants.customDirectories.update(draft.id, body) : session.admin.tenants.customDirectories.create(body);
    },
    onSuccess: onSaved,
    onError: (error) => {
      setProblem(isApiError(error) && error.code === 'DIRECTORY_NAME_TAKEN' ? m.nameTaken : failureOf(error));
      setFocusOn((n) => n + 1);
    },
  });
  const submit = () => {
    if (save.isPending) return;
    const found = directoryProblem(form, directories);
    setProblem(found);
    if (found) setFocusOn((n) => n + 1);
    else save.mutate(form);
  };
  const busy = save.isPending;
  return (
    <div className="ds-form" aria-busy={busy}>
      <h3 className="ds-form__title">{form.id ? m.editTitle : m.newTitle}</h3>
      {editing?.usedBy.length ? (
        <p className="ds-form__warning" role="note">
          <FlowIcon name="warning" />
          <span>{m.usedByWarning(editing.usedBy.map((unit) => unit.name))}</span>
        </p>
      ) : null}
      <div className="ds-form__field">
        <span className="ds-form__labelline">
          <label htmlFor={`${id}n`} className="ds-form__label">
            {m.name}
          </label>
          <span className="ds-form__count" aria-hidden="true">
            {m.count(form.name.length, DIRECTORY_NAME_LIMIT)}
          </span>
        </span>
        <input
          ref={nameField}
          id={`${id}n`}
          className="ds-input"
          type="text"
          maxLength={DIRECTORY_NAME_LIMIT}
          autoComplete="off"
          placeholder={m.namePlaceholder}
          value={form.name}
          aria-invalid={at === 'name' || undefined}
          aria-describedby={at === 'name' ? `${id}e` : undefined}
          readOnly={busy}
          onChange={(event) => {
            setForm({ ...form, name: event.target.value.slice(0, DIRECTORY_NAME_LIMIT) });
            setProblem(null);
          }}
        />
        {problemLine('name')}
      </div>
      <div className="ds-form__field">
        <label htmlFor={`${id}g`} className="ds-form__label">
          {m.groups}
        </label>
        <div className="ds-chipfield">
          {form.groups.map((group) => (
            <span key={group._id} className="ds-gchip">
              {group.name}
              <button type="button" aria-label={m.removeGroup(group.name)} disabled={busy} onClick={() => setForm({ ...form, groups: form.groups.filter((one) => one._id !== group._id) })}>
                <FlowIcon name="close" />
              </button>
            </span>
          ))}
          <input
            ref={groupsField}
            id={`${id}g`}
            type="search"
            autoComplete="off"
            spellCheck={false}
            placeholder={m.groupsPlaceholder}
            value={query}
            readOnly={busy}
            aria-invalid={at === 'groups' || undefined}
            aria-describedby={at === 'groups' ? `${id}h ${id}e` : `${id}h`}
            onChange={(event) => setQuery(event.target.value)} />
        </div>
        <span id={`${id}h`} className="ds-form__hint">
          {m.onlySecurity}
        </span>
        {query.trim() && search && found.data ? (
          results.length ? (
            <ul className="ds-results" aria-label={m.groupsFound}>
              {results.map((group) => (
                <li key={group._id}>
                  <button
                    type="button"
                    className="ds-result"
                    onClick={() => {
                      setForm({ ...form, groups: [...form.groups, { _id: group._id, name: group.name, email: group.email }] });
                      setQuery('');
                      setProblem(null);
                    }}
                  >
                    <span className="ds-result__text">
                      <span className="ds-result__name">
                        <span className="ws-console-hidden">{m.addPrefix} </span>
                        {group.name}
                      </span>{' '}
                      <span className="ds-result__detail">{group.email}</span>
                    </span>
                    <span className="ds-add ds-add--small" aria-hidden="true">
                      <FlowIcon name="plus" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ds-help">{m.noGroups}</p>
          )
        ) : null}
        {problemLine('groups')}
      </div>
      {problemLine('form')}
      <div className="ds-form__actions">
        <FlowButton size="small" onPress={onCancel} isDisabled={busy}>
          {directorySettingsMessages.cancel}
        </FlowButton>
        <FlowButton size="small" variant="primary" onPress={submit} isPending={busy} pendingLabel={form.id ? m.saving : m.creating}>
          {form.id ? m.save : m.create}
        </FlowButton>
      </div>
    </div>
  );
}
