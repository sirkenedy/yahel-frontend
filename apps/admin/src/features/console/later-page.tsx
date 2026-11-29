import { ConsolePage, ConsolePlaceholder, FlowLink } from '@yahel/ui';
import type { FlowIconName } from '@yahel/ui';
import { consoleMessages, laterMessages as m, navWords } from './messages';
import { crumbsOf, isNavId, pageTitleOf } from './nav-tree';
import type { NavId } from './nav-tree';

const BackHome = ({ slot }: { slot: string }) => (
  <FlowLink href={`/u/${slot}/`} variant="link">
    {m.backHome}
  </FlowLink>
);

/** A page of the menu whose screens are not designed yet: its name, what it will be for, and the way back. */
export function LaterPage({ slot, page }: { slot: string; page: string }) {
  if (!isNavId(page)) {
    return (
      <ConsolePage title={m.notFoundTitle}>
        <ConsolePlaceholder icon="search" look="page" title={m.notFoundTitle} action={<BackHome slot={slot} />}>
          {m.notFound}
        </ConsolePlaceholder>
      </ConsolePage>
    );
  }
  const words: { label: string; about?: string } = navWords[page];
  const crumbs = crumbsOf(slot, page);
  return (
    <ConsolePage crumbs={crumbs} crumbsLabel={consoleMessages.crumbs} title={pageTitleOf(slot, page)} lede={words.about} ledeLook="page">
      <ConsolePlaceholder icon="sparkle" look="page" title={m.title} action={<BackHome slot={slot} />}>
        {m.body(crumbs.map((crumb) => crumb.label).join(' › '))}
      </ConsolePlaceholder>
    </ConsolePage>
  );
}

export interface PlannedPageProps {
  slot: string;
  /** Where the page sits in the menu. */
  id: NavId;
  icon: FlowIconName;
  title: string;
  body: string;
  planned: readonly string[];
}

/** A designed section page that says what is coming and when: Billing, Security, Apps. */
export function PlannedPage({ slot, id, icon, title, body, planned }: PlannedPageProps) {
  return (
    <ConsolePage crumbs={crumbsOf(slot, id)} crumbsLabel={consoleMessages.crumbs} title={title}>
      <ConsolePlaceholder icon={icon} look="section" title={m.coming} planned={planned} plannedLabel={m.planned} action={<BackHome slot={slot} />}>
        {body}
      </ConsolePlaceholder>
    </ConsolePage>
  );
}
