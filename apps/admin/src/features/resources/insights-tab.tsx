import { ConsolePlaceholder } from '@yahel/ui';
import { resourcesMessages } from './messages';

const m = resourcesMessages.insights;

/** Room insights need bookings, attendance and check-ins, which come with Calendar (backend plan §1.11); until then the tab says what is coming. */
export function InsightsTab() {
  return (
    <ConsolePlaceholder icon="bar-chart" align="center" title={m.title} planned={m.planned} plannedLabel={m.plannedLabel}>
      {m.body}
    </ConsolePlaceholder>
  );
}
