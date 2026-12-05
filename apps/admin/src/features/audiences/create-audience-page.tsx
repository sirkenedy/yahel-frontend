import { audiencesMessages as m } from './messages';
import { AudiencesPlaceholder } from './placeholder';
import type { AudiencesPageProps } from './placeholder';

/** Creating a target audience: its name and description. */
export function CreateAudiencePage({ slot, crumbs, crumbsLabel }: AudiencesPageProps) {
  return <AudiencesPlaceholder slot={slot} crumbs={crumbs} crumbsLabel={crumbsLabel} title={m.createTitle} />;
}
