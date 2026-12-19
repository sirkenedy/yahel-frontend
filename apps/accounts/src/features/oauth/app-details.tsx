import { AppDetailsDialog, FlowFactList, FlowStep } from '@yahel/ui';
import { appAccessMessages as m } from './messages';
import { siteName } from './screen';
import { AppTag } from './screens/parts';
import type { AppFacts } from './screens/parts';

export interface AppDetailsProps {
  app: AppFacts;
  developer: string | null;
  website: string | null;
  /** "March 2026". */
  since: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

/** Screen 06: who makes the app, opened from its name. Everything here is the developer's own word except the tag. */
export function AppDetails({ app, developer, website, since, isOpen, onOpenChange }: AppDetailsProps) {
  const facts = [
    ...(developer ? [{ label: m.developer, value: <span data-blurtext>{developer}</span> }] : []),
    ...(website
      ? [
          {
            label: m.website,
            value: (
              <FlowStep.NoteLink href={website} newTabLabel={m.newTab}>
                {siteName(website)}
              </FlowStep.NoteLink>
            ),
          },
        ]
      : []),
    { label: m.usingSince, value: since },
  ];
  return (
    <AppDetailsDialog isOpen={isOpen} onOpenChange={onOpenChange} app={{ name: app.name, logoUrl: app.logoUrl }} tag={<AppTag verified={app.verified} />} closeLabel={m.close} note={app.verified ? m.checkedNote : m.notCheckedNote}>
      <FlowFactList items={facts} />
    </AppDetailsDialog>
  );
}
