import { ConsoleIcon, FlowButton, FlowIcon, FlowSwitch } from '@yahel/ui';
import type { ReactNode } from 'react';
import { directorySettingsMessages } from './messages';
import type { TraceRow } from './settings';

const m = directorySettingsMessages;

export interface CardTag {
  text: string;
  tone: 'info' | 'warning' | 'neutral' | 'success';
}

/** A setting's card head: the name, its tags, the action at the end of the line and the sentence under it. */
export function CardHead({ title, tags, intro, action }: { title: string; tags: readonly CardTag[]; intro: string; action?: ReactNode }) {
  return (
    <div className="ds-card__head">
      <div className="ds-card__titleline">
        <div className="ds-card__titles">
          <h2 className="ds-card__name">{title}</h2>
          {tags.map((tag) => (
            <span key={tag.text} className="ds-tag" data-tone={tag.tone}>
              {tag.text}
            </span>
          ))}
        </div>
        {action}
      </div>
      <p className="ds-card__intro">{intro}</p>
    </div>
  );
}

/** A quiet text button on a card's title line: "Use Northwind Studio's setting", "Remove setting". */
export function CardAction({ icon, children, onPress }: { icon?: 'undo'; children: string; onPress: () => void }) {
  return (
    <button type="button" className="ds-textbutton" onClick={onPress}>
      {icon ? <ConsoleIcon name={icon} /> : null}
      {children}
    </button>
  );
}

/** A note inside a card with one button: the Guests note on Directory contents. */
export function CardNote({ tone, icon, title, children, action }: { tone: 'info' | 'warning'; icon: 'info' | 'warning'; title?: string; children: string; action?: { label: string; onPress: () => void } }) {
  return (
    <div className="ds-note" role="note" data-tone={tone}>
      <FlowIcon name={icon} />
      <span className="ds-note__text">
        {title ? <span className="ds-note__title">{title}</span> : null}
        <span className={title ? 'ds-note__soft' : undefined}>{children}</span>
      </span>
      {action ? (
        <FlowButton size="small" onPress={action.onPress}>
          {action.label}
        </FlowButton>
      ) : null}
    </div>
  );
}

export interface SwitchItem {
  field: string;
  label: string;
  about: string;
  on: boolean;
  changed: boolean;
}

/** The switches in their sections; for a person, each as "Can change" or "Can't change", read only. */
export function SwitchSections({ sections, contents, readOnly, onToggle }: { sections: readonly { name: string; items: readonly SwitchItem[] }[]; contents: boolean; readOnly: boolean; onToggle: (field: string) => void }) {
  return (
    <div className="ds-sections">
      {sections.map((section) => (
        <section key={section.name} className="ds-section" aria-label={section.name}>
          <span className="ds-label ds-section__label" aria-hidden="true">
            {section.name}
          </span>
          {section.items.map((item) => (
            <div key={item.field} className="ds-item">
              <div className="ds-item__text">
                <span className="ds-item__name">
                  {item.label}
                  {item.changed ? (
                    <span className="ds-changed" title={m.card.changed}>
                      <span className="ws-console-hidden">{m.card.changed}</span>
                    </span>
                  ) : null}
                </span>
                <span className="ds-item__about">{item.about}</span>
              </div>
              {readOnly ? (
                <span className="ds-item__value" data-on={item.on || undefined}>
                  <span className="ds-item__mark" aria-hidden="true">
                    <FlowIcon name={item.on ? 'check' : 'close'} />
                  </span>
                  <span className="ds-item__word">{contents ? (item.on ? m.card.shown : m.card.hidden) : item.on ? m.card.canChange : m.card.cantChange}</span>
                </span>
              ) : (
                <FlowSwitch label={contents ? m.card.switchContents(item.label) : m.card.switchProfile(item.label)} isSelected={item.on} onChange={() => onToggle(item.field)} />
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

/** "Why this applies": numbered steps, the one that applies marked, each with Open. */
export function WhyTrace({ rows, onOpen }: { rows: readonly TraceRow[]; onOpen: (row: TraceRow) => void }) {
  return (
    <section className="ds-trace" aria-label={m.why.title}>
      <span className="ds-label ds-trace__label" aria-hidden="true">
        {m.why.title}
      </span>
      <ol className="ds-trace__steps">
        {rows.map((row) => (
          <li key={`${row.type}-${row.id}`} className="ds-step" data-applies={row.applies || undefined}>
            <span className="ds-step__n" aria-hidden="true">
              {row.n}
            </span>
            <span className="ds-step__text">
              <span className="ds-step__titleline">
                <span className="ds-step__title">{row.title}</span>
                {row.applies ? (
                  <>
                    {' '}
                    <span className="ds-tag" data-tone="success">
                      {m.why.applies}
                    </span>
                  </>
                ) : null}
              </span>{' '}
              <span className="ds-step__detail">{row.detail}</span>
            </span>
            {row.isDefault ? null : (
              <button type="button" className="ds-textbutton" aria-label={m.why.openStep(row.title)} onClick={() => onOpen(row)}>
                {m.why.open}
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A card in place of a setting: nothing picked yet, or nothing to pick. */
export function EmptyCard({ title, text }: { title: string; text: string }) {
  return (
    <div className="ds-card ds-empty">
      <span className="ds-empty__icon" aria-hidden="true">
        <FlowIcon name="search" />
      </span>
      <h2 className="ds-empty__title">{title}</h2>
      <p className="ds-empty__text">{text}</p>
    </div>
  );
}
