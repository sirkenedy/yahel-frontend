import { ConsoleCard, FlowButton, FlowChip, FlowChips, FlowLink, FlowNotice } from '@yahel/ui';
import { useState } from 'react';
import { activityMessages as m } from './messages';

type Filter = keyof typeof m.filters;

/** The Activity tab as designed. No endpoint gives an administrator someone's sign-ins or changes yet, so the lists are empty and say why. */
export function UserActivity({ name, slot }: { name: string; slot: string }) {
  const [filter, setFilter] = useState<Filter>('all');
  return (
    <div className="user-tab">
      <FlowNotice tone="info">{m.later}</FlowNotice>
      <div className="user-tab__columns">
        <ConsoleCard title={m.recent} icon="clock">
          <p className="ws-console-muted">{m.range}</p>
          <FlowChips label={m.show} isLabelHidden value={filter} onChange={setFilter} layout="filter">
            {(Object.keys(m.filters) as Filter[]).map((key) => (
              <FlowChip key={key} value={key}>
                {m.filters[key]}
              </FlowChip>
            ))}
          </FlowChips>
          <p className="ws-console-muted">{m.none}</p>
        </ConsoleCard>
        <ConsoleCard title={m.check} icon="shield">
          <p className="ws-console-muted">{m.checkBody(name)}</p>
          <ul className="user-checks">
            {m.checks.map((check) => (
              <li key={check}>
                <span>{check}</span>
                <FlowButton size="small" isDisabled aria-label={m.viewLabel(check)}>
                  {m.view}
                </FlowButton>
              </li>
            ))}
          </ul>
          <FlowLink href={`/u/${slot}/later/alerts`} variant="link">
            {m.audit}
          </FlowLink>
        </ConsoleCard>
      </div>
    </div>
  );
}
