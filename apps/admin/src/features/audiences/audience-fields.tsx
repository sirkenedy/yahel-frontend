import { useQuery } from '@tanstack/react-query';
import type { AdminSession } from '../../shared/admin-session';
import { FlowIcon } from '@yahel/ui';
import { useEffect, useId, useState } from 'react';
import { audiencesMessages } from './messages';
import { nameCheckQuery } from './queries';

const m = audiencesMessages.form;

/** The backend's limits (`CreateTargetAudienceDto`). */
export const NAME_LIMIT = 40;
export const DESCRIPTION_LIMIT = 150;
/** How long typing must pause before the name is checked. */
const CHECK_PAUSE = 300;

export interface AudienceDraft {
  name: string;
  description: string;
}

/**
 * Whether the typed name is taken, checked once typing pauses. `unchanged` is the audience's own name when editing,
 * which is never reported as taken. Advice only: creating or saving decides.
 */
export function useNameTaken(session: AdminSession, tenantId: string, typed: string, unchanged?: string) {
  const name = typed.trim();
  const [settled, setSettled] = useState(name);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(name), CHECK_PAUSE);
    return () => clearTimeout(timer);
  }, [name]);
  const asked = settled && settled.toLowerCase() !== unchanged?.trim().toLowerCase() ? settled : '';
  const check = useQuery(nameCheckQuery(session, tenantId, asked));
  return Boolean(asked && asked === name && check.data && !check.data.available);
}

interface FieldProps {
  label: string;
  note?: string;
  value: string;
  limit: number;
  error?: string | null;
  onChange: (value: string) => void;
  multiline?: boolean;
  isDisabled?: boolean;
}

/** A labelled field with its count of characters against the limit, and what is wrong under it. */
function CountedField({ label, note, value, limit, error, onChange, multiline, isDisabled }: FieldProps) {
  const id = useId();
  const described = [`${id}-count`, error ? `${id}-error` : null].filter(Boolean).join(' ');
  const shared = { id, value, maxLength: limit, disabled: isDisabled, autoComplete: 'off', 'aria-invalid': Boolean(error), 'aria-describedby': described, className: 'ws-flow-field__input' };
  return (
    <div className="aud-field">
      <div className="aud-field__top">
        <label htmlFor={id} className="aud-field__label">
          {label}
          {note ? <span className="aud-field__note"> · {note}</span> : null}
        </label>
        <span id={`${id}-count`} className="aud-field__count">
          <span aria-hidden="true">{m.counter(value.length, limit)}</span>
          <span className="ws-console-hidden">{m.counterLabel(value.length, limit)}</span>
        </span>
      </div>
      <div className="ws-flow-field__control aud-field__control" data-multiline={multiline || undefined}>
        {multiline ? <textarea {...shared} rows={3} onChange={(event) => onChange(event.target.value.slice(0, limit))} /> : <input {...shared} type="text" spellCheck={false} onChange={(event) => onChange(event.target.value.slice(0, limit))} />}
      </div>
      {error ? (
        <span id={`${id}-error`} className="aud-field__error" role="alert">
          <FlowIcon name="alert" />
          <span>{error}</span>
        </span>
      ) : null}
    </div>
  );
}

export interface AudienceFieldsProps {
  draft: AudienceDraft;
  onChange: (draft: AudienceDraft) => void;
  nameError?: string | null;
  isDisabled?: boolean;
}

/** An audience's name and description, each counted against its limit. */
export function AudienceFields({ draft, onChange, nameError, isDisabled }: AudienceFieldsProps) {
  return (
    <>
      <CountedField label={m.name} value={draft.name} limit={NAME_LIMIT} error={nameError} isDisabled={isDisabled} onChange={(name) => onChange({ ...draft, name })} />
      <CountedField label={m.description} note={m.optional} value={draft.description} limit={DESCRIPTION_LIMIT} isDisabled={isDisabled} multiline onChange={(description) => onChange({ ...draft, description })} />
    </>
  );
}

/** A note inside a card or form: who can see the name, or what groups change. */
export const AudienceNote = ({ children, tone = 'warning' }: { children: string; tone?: 'warning' | 'info' }) => (
  <p className="aud-note" data-tone={tone}>
    <FlowIcon name={tone === 'warning' ? 'warning' : 'info'} />
    <span>{children}</span>
  </p>
);

/** The audience's square mark: a target, as people will see it in sharing. */
export const AudienceMark = ({ size = 'small' }: { size?: 'small' | 'medium' | 'large' }) => (
  <span className="aud-mark" data-size={size} aria-hidden="true">
    <FlowIcon name="target" />
  </span>
);

/** How the audience will look when someone shares. */
export function AudiencePreview({ draft }: { draft: AudienceDraft }) {
  const name = draft.name.trim();
  return (
    <div className="aud-preview">
      <span className="aud-preview__label">{m.preview}</span>
      <span className="aud-preview__row">
        <AudienceMark />
        <span className="aud-preview__text">
          <span className="aud-preview__name" data-empty={!name || undefined}>
            {name || m.previewName}
          </span>
          {draft.description.trim() ? <span className="aud-preview__about">{draft.description.trim()}</span> : null}
        </span>
      </span>
    </div>
  );
}
