import { ConsoleCard, ConsoleColumns, FlowChip, FlowChips, FlowLink } from '@yahel/ui';
import { useState } from 'react';
import { activityMessages as m } from './messages';

type Filter = keyof typeof m.filters;

/** The Activity tab as designed. No endpoint gives an administrator someone's sign-ins or changes yet, so the lists say so where the board puts them. */
export function UserActivity({ name, organisation, slot }: { name: string; organisation: string; slot: string }) {
  const [filter, setFilter] = useState<Filter>('all');
  const later = `/u/${slot}/later/alerts`;
  return (
    <div className="user-tab">
      <ConsoleColumns
        start={
          <ConsoleCard title={m.recent} action={<span className="user-range">{m.range}</span>}>
            <FlowChips label={m.show} isLabelHidden value={filter} onChange={setFilter} layout="filter">
              {(Object.keys(m.filters) as Filter[]).map((key) => (
                <FlowChip key={key} value={key}>
                  {m.filters[key]}
                </FlowChip>
              ))}
            </FlowChips>
            <span className="user-empty">{m.none}</span>
          </ConsoleCard>
        }
        end={
          <ConsoleCard title={m.check} subtitle={m.checkBody(name)} icon="shield-outline">
            <ul className="user-checks">
              {m.checks(organisation).map((check) => (
                <li key={check}>
                  <span>{check}</span>
                  <FlowLink href={later} variant="link" aria-label={m.viewLabel(check)}>
                    {m.view}
                  </FlowLink>
                </li>
              ))}
            </ul>
            <FlowLink href={later} variant="link">
              {m.audit}
            </FlowLink>
          </ConsoleCard>
        }
      />
    </div>
  );
}
