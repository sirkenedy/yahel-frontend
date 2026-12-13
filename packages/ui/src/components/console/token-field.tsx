import { useId, useRef, useState } from 'react';
import type { ClipboardEvent, KeyboardEvent } from 'react';
import { FlowIcon } from '../flow/flow-icon';

export interface TokenFieldToken {
  id: string;
  text: string;
  /** Why this token can't be used, when it can't: it is outlined and its name says so. */
  problem?: string | null;
}

export interface TokenFieldProps {
  /** The field's visible label: "Email addresses". */
  label: string;
  /** How to add, on the label's line: "Press Enter after each, or paste a list". */
  hint?: string;
  placeholder?: string;
  tokens: readonly TokenFieldToken[];
  /** Called with the pieces of what was typed or pasted, split at spaces, commas and semicolons. */
  onAdd: (texts: string[]) => void;
  onRemove: (id: string) => void;
  /** Names a token's remove button: "Remove ada@client.example". */
  removeLabel: (text: string) => string;
  /** Names the list of tokens: "Addresses added". */
  listLabel: string;
  /** The button that adds what is typed, shown while there is text: "Add". */
  addLabel: string;
  /** A message under the field. */
  error?: string | null;
  /** `email` brings up a keyboard for addresses. The field stays plain text, as an email field trims the space that ends a token. */
  type?: 'email' | 'text';
  isDisabled?: boolean;
}

const piecesOf = (text: string) =>
  text
    .split(/[\s,;]+/)
    .map((piece) => piece.trim().replace(/^<|>$/g, ''))
    .filter(Boolean);

/**
 * A field that turns typed text into tokens (`token-field.md`): Enter, Tab, a comma, a space or leaving the field
 * makes a token, a pasted list makes several, and Backspace in an empty field removes the last one.
 */
export function TokenField({ label, hint, placeholder, tokens, onAdd, onRemove, removeLabel, listLabel, addLabel, error, type = 'text', isDisabled = false }: TokenFieldProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const add = (value: string) => {
    const pieces = piecesOf(value);
    setText('');
    if (pieces.length) onAdd(pieces);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if ((event.key === 'Enter' || event.key === 'Tab') && text.trim()) {
      if (event.key === 'Enter') event.preventDefault();
      add(text);
    } else if (event.key === 'Backspace' && !text && tokens.length) {
      onRemove(tokens[tokens.length - 1]!.id);
    }
  };
  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text');
    if (!/[\s,;]/.test(pasted.trim())) return;
    event.preventDefault();
    add(`${text} ${pasted}`);
  };
  const remove = (token: TokenFieldToken) => {
    onRemove(token.id);
    input.current?.focus();
  };
  const described = [hint ? `${id}h` : null, error ? `${id}e` : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className="ws-console-tokens">
      <div className="ws-console-tokens__head">
        <label className="ws-console-tokens__label" htmlFor={id}>
          {label}
        </label>
        {hint ? (
          <span id={`${id}h`} className="ws-console-tokens__hint">
            {hint}
          </span>
        ) : null}
      </div>
      <div className="ws-console-tokens__field" data-invalid={error ? true : undefined}>
        {tokens.length ? (
          <ul className="ws-console-tokens__list" aria-label={listLabel}>
            {tokens.map((token) => (
              <li key={token.id} className="ws-console-tokens__token" data-problem={token.problem ? true : undefined}>
                <span className="ws-console-tokens__mark" aria-hidden="true">
                  <FlowIcon name={token.problem ? 'alert' : 'check'} />
                </span>
                <span className="ws-console-tokens__text" data-sensitive>
                  {token.text}
                </span>
                {token.problem ? <span className="ws-console-hidden">, {token.problem}</span> : null}
                <button type="button" className="ws-console-tokens__remove" aria-label={removeLabel(token.text)} disabled={isDisabled} onClick={() => remove(token)}>
                  <FlowIcon name="close" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <input
          ref={input}
          id={id}
          className="ws-console-tokens__input"
          type="text"
          inputMode={type === 'email' ? 'email' : undefined}
          autoCapitalize="off"
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={text}
          disabled={isDisabled}
          aria-describedby={described}
          aria-invalid={error ? true : undefined}
          onChange={(event) => {
            const value = event.target.value.replace(/^[\s,;]+/, '');
            if (/[\s,;]/.test(value)) add(value);
            else setText(value);
          }}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onBlur={() => {
            if (text.trim()) add(text);
          }}
        />
        {text.trim() ? (
          <button type="button" className="ws-console-tokens__add" onMouseDown={(event) => event.preventDefault()} onClick={() => add(text)}>
            {addLabel}
          </button>
        ) : null}
      </div>
      {error ? (
        <p id={`${id}e`} className="ws-console-tokens__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
