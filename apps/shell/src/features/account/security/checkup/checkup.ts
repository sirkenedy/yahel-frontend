import type { LinkedApp, SecurityCheckup } from '@yahel/api-client';
import { readsMail } from '../../linked-apps/linked-apps';
import { securityMessages } from '../messages';
import { deviceFamilies } from '../security';
import type { CheckupSection } from './checkup-search';
import { checkupMessages as c } from './messages';

/** How a section stands: something to do, all well, or worth knowing (apps that can see data). */
export type SectionTone = 'warning' | 'success' | 'info';

export interface SectionSummary {
  id: CheckupSection;
  title: string;
  detail: string;
  tone: SectionTone;
}

/** Linked apps that can see or change data. */
export const appsWithData = (apps: readonly LinkedApp[]) => apps.filter((app) => app.dataAccess.length > 0);

/** An app not reviewed yet that reads all the person's mail: "risky access", as the prototype counts it. */
export const isRisky = (app: LinkedApp) => app.needsReview && readsMail(app);

/** The four sections' headers, in the board's order, from the checkup's own counts. */
export function sectionSummaries(checkup: SecurityCheckup): SectionSummary[] {
  const signIn = checkup.signInAndRecovery.recommendations.length;
  const families = deviceFamilies([{ devices: checkup.devices.items }]);
  const sessions = families.reduce((sum, family) => sum + family.sessionCount, 0);
  const withData = appsWithData(checkup.linkedApps.items);
  const risky = withData.filter(isRisky).length;
  const toReview = checkup.linkedApps.toReviewCount;
  return [
    { id: 'signin', title: c.signIn.title, detail: signIn ? c.signIn.todo(signIn) : c.signIn.ok, tone: signIn ? 'warning' : 'success' },
    {
      id: 'devices',
      title: c.devices.title,
      detail: checkup.devices.toCheckCount ? c.devices.toCheck(checkup.devices.toCheckCount) : c.devices.ok(sessions, families.length),
      tone: checkup.devices.toCheckCount ? 'warning' : 'success',
    },
    {
      id: 'activity',
      title: c.activity.title,
      detail: checkup.activity.toCheckCount ? c.activity.toCheck(checkup.activity.toCheckCount) : checkup.activity.items.length ? c.activity.ok : c.activity.none,
      tone: checkup.activity.toCheckCount ? 'warning' : 'success',
    },
    {
      id: 'apps',
      title: c.apps.title,
      detail: risky ? c.apps.risky(risky) : toReview ? securityMessages.recommendations.reviewLinkedApps.title(toReview) : withData.length ? c.apps.withData(withData.length) : c.apps.none,
      tone: risky || toReview ? 'warning' : withData.length ? 'info' : 'success',
    },
  ];
}

/** The section open as the page opens: the one asked for, else the first with something to do, else none. */
export const firstOpen = (summaries: readonly SectionSummary[], asked: CheckupSection | null) => asked ?? summaries.find((summary) => summary.tone === 'warning')?.id ?? null;
