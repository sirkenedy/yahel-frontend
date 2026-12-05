import { audiencesMessages as m } from './messages';
import { AudiencesPlaceholder } from './placeholder';
import type { AudiencesPageProps } from './placeholder';

/** One target audience: its members and where it is suggested. */
export function AudiencePage({ slot, crumbs, crumbsLabel }: AudiencesPageProps & { audienceId: string }) {
  return <AudiencesPlaceholder slot={slot} crumbs={crumbs} crumbsLabel={crumbsLabel} title={m.audienceTitle} />;
}
