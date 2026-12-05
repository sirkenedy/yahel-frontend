import { audiencesMessages as m } from './messages';
import { AudiencesPlaceholder } from './placeholder';
import type { AudiencesPageProps } from './placeholder';

/** Directory › Target audiences: the audiences people are offered when they share. */
export function AudiencesPage({ slot, crumbs, crumbsLabel }: AudiencesPageProps) {
  return <AudiencesPlaceholder slot={slot} crumbs={crumbs} crumbsLabel={crumbsLabel} title={m.title} backToList={false} />;
}
