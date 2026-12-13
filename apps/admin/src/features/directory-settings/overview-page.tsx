import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ConsoleCrumb, ConsoleIconName } from '@yahel/ui';
import { ConsoleIcon, ConsolePage, FlowButton, FlowIcon, FlowNotice } from '@yahel/ui';
import type { AdminSession } from '../../shared/admin-session';
import { loadFailureOf } from './failures';
import { directorySettingsMessages } from './messages';
import { overviewQuery } from './queries';
import { elsewhereText, fieldsOn } from './settings';
import type { SwitchValue } from './settings';
import './directory-settings.css';

const m = directorySettingsMessages;
const o = m.overview;

export interface DirectorySettingsPageProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
}

const pages = {
  sharing: '/u/$slot/directory-settings/sharing',
  'profile-editing': '/u/$slot/directory-settings/profile-editing',
  visibility: '/u/$slot/directory-settings/visibility',
  contents: '/u/$slot/directory-settings/contents',
} as const;

interface Row {
  section: keyof typeof pages;
  icon: ConsoleIconName;
  title: string;
  scope: string;
  about: string;
  facts: [string, string][];
}

/** Directory settings: the four settings in a list, each with how widely it can be set and where it stands now. */
export function DirectorySettingsPage({ session, tenantId, organisation, slot, crumbs, crumbsLabel }: DirectorySettingsPageProps) {
  const overview = useQuery(overviewQuery(session, tenantId));
  const data = overview.data;
  const rows: Row[] = data
    ? [
        { section: 'sharing', icon: 'share', title: o.sharing.title, scope: o.sharing.scope, about: o.sharing.about(organisation), facts: [[o.sharing.key1, data.sharing.contactSharing ? o.on : o.off], [o.sharing.key2, m.sharing.outsideWord(data.sharing.externalApps)]] },
        {
          section: 'profile-editing',
          icon: 'person-edit',
          title: o.profile.title,
          scope: o.profile.scope,
          about: o.profile.about,
          facts: [[o.profile.key1, o.profileList(fieldsOn(data.profileEditing.value as SwitchValue) as Parameters<typeof o.profileList>[0])], [o.setDifferently, elsewhereText(data.profileEditing.setDifferentlyIn.units, data.profileEditing.setDifferentlyIn.groupCount)]],
        },
        { section: 'visibility', icon: 'eye', title: o.visibility.title, scope: o.visibility.scope, about: o.visibility.about, facts: [[o.visibility.key1, o.visibilityWord(data.visibility.value, organisation)], [o.setDifferently, elsewhereText(data.visibility.setDifferentlyIn.units, data.visibility.setDifferentlyIn.groupCount)]] },
        { section: 'contents', icon: 'tiles', title: o.contents.title, scope: o.contents.scope, about: o.contents.about, facts: [[o.contents.key1, o.contentsList(data.contents.value)], [o.setDifferently, elsewhereText(data.contents.setDifferentlyIn.units, data.contents.setDifferentlyIn.groupCount)]] },
      ]
    : [];
  return (
    <ConsolePage crumbs={crumbs} crumbsLabel={crumbsLabel} title={m.title} lede={m.lede(organisation)}>
      {data ? (
        <>
          <nav className="ds-rows" aria-label={o.label}>
            {rows.map((row) => (
              <Link key={row.section} className="ds-row" to={pages[row.section]} params={{ slot }}>
                <span className="ds-row__icon" aria-hidden="true">
                  <ConsoleIcon name={row.icon} />
                </span>
                <span className="ds-row__head">
                  <span className="ds-row__titleline">
                    <span className="ds-row__title">{row.title}</span> <span className="ds-tag">{row.scope}</span>
                  </span>
                  <span className="ds-row__about">{row.about}</span>
                </span>
                <span className="ds-row__facts">
                  {row.facts.map(([key, value]) => (
                    <span key={key} className="ds-row__fact">
                      <span className="ds-row__key">{key}</span> <span className="ds-row__value">{value}</span>
                    </span>
                  ))}
                </span>
                <span className="ds-row__chevron" aria-hidden="true">
                  <FlowIcon name="chevron-forward" />
                </span>
              </Link>
            ))}
          </nav>
          <p className="ds-footnote">
            <FlowIcon name="info" />
            <span>{o.footnote}</span>
          </p>
        </>
      ) : overview.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void overview.refetch()}>{m.tryAgain}</FlowButton>}>
          {loadFailureOf(overview.error)}
        </FlowNotice>
      ) : (
        <div role="status" aria-label={m.loading} className="ws-skeleton ds-skeleton" />
      )}
    </ConsolePage>
  );
}
