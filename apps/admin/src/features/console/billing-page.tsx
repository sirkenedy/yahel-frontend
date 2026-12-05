import { useQuery } from '@tanstack/react-query';
import type { AdminSession } from '../../shared/admin-session';
import { consoleWorkspaceQuery } from './billing';
import { PlannedPage } from './later-page';
import { plannedPages } from './messages';

const day = (iso: string) => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));

/** Billing, drawn for later, with the trial's end date once the server says it. */
export function BillingPage({ session, tenantId, slot }: { session: Pick<AdminSession, 'admin'>; tenantId: string; slot: string }) {
  const billing = useQuery(consoleWorkspaceQuery(session, tenantId)).data?.billing;
  const words = plannedPages.billing;
  const endsAt = billing?.trial.endsAt;
  const trial = !billing || !endsAt ? null : billing.status === 'trialing' ? words.trialUntil(day(endsAt)) : billing.trial.ended ? words.trialEnded(day(endsAt)) : null;
  return <PlannedPage slot={slot} id="subs" icon="card" title={words.title} body={trial ? `${words.body} ${trial}` : words.body} planned={words.planned} />;
}
