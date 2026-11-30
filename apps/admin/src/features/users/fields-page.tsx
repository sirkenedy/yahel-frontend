import { ConsolePage, FlowButton, FlowIcon, FlowNotice } from '@yahel/ui';
import type { ConsoleCrumb } from '@yahel/ui';
import { fieldsMessages as m, userMessages } from './messages';

export interface FieldsPageProps {
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
}

/** The details kept on everyone's profile. Custom fields have no endpoint yet, so only the built-in ones are listed and adding is disabled. */
export function FieldsPage({ slot, crumbs, crumbsLabel }: FieldsPageProps) {
  return (
    <ConsolePage
      wide
      back={{ href: `/u/${slot}/users`, label: userMessages.usersBack }}
      crumbs={[...crumbs, { label: m.title }]}
      crumbsLabel={crumbsLabel}
      title={m.title}
      lede={m.lede}
      actions={
        <FlowButton variant="primary" icon="plus" isDisabled aria-describedby="fields-later">
          {m.add}
        </FlowButton>
      }
    >
      <FlowNotice tone="info">
        <span id="fields-later">{m.later}</span>
      </FlowNotice>
      <section className="fields-section" aria-labelledby="fields-yours">
        <h2 id="fields-yours" className="ws-console-section-label">
          {m.yours}
        </h2>
        <div className="fields-card">
          <p className="user-empty">{m.noneYet}</p>
        </div>
      </section>
      <section className="fields-section" aria-labelledby="fields-built-in">
        <h2 id="fields-built-in" className="ws-console-section-label">
          {m.builtIn}
        </h2>
        <div className="fields-grid">
          {m.groups.map((group) => (
            <section key={group.name} className="fields-card" aria-label={group.name}>
              <span className="fields-card__head">
                <h3 className="fields-card__title">{group.name}</h3>
                <span className="fields-card__lock" title={m.locked}>
                  <FlowIcon name="lock" />
                  <span className="ws-console-hidden">{m.locked}</span>
                </span>
              </span>
              <span className="fields-card__about">{group.about}</span>
              <ul className="fields-tags">
                {group.fields.map((field) => (
                  <li key={field}>{field}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </ConsolePage>
  );
}
