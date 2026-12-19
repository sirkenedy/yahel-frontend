import type { OAuthScope } from '@yahel/api-client';
import { AppHandshake, FlowAside, FlowDisclosure, FlowHint, FlowIdentityRow, FlowNotice, FlowStep, ScopeList } from '@yahel/ui';
import type { Feedback } from '../../../flow/feedback';
import { appAccessMessages as m } from '../messages';
import { scopeIcon } from '../screen';
import { AccountButton, AppActions, AppName, AppPageLink, AppPolicies, AppTag, LeaveFeedback } from './parts';
import type { AccountFacts, AppFacts } from './parts';

export interface ConsentScreenProps {
  app: AppFacts;
  account: AccountFacts;
  /** The sensitive scopes still to grant. */
  asked: readonly OAuthScope[];
  /** What the app was given before: `null` on a first request, which shows "wants access" instead of "wants more access". */
  held: readonly string[] | null;
  /** Whether basic sign-in (name, email address, photo) comes with it. */
  sharesBasics: boolean;
  ticked: readonly string[];
  onTick: (ticked: string[]) => void;
  openDetails: () => void;
  onCancel: () => void;
  onContinue: () => void;
  feedback: Feedback | null;
  isBusy: boolean;
}

/** Screens 04, 05, 11 and 12: what the app may use, ticked box by box. */
export function ConsentScreen({ app, account, asked, held, sharesBasics, ticked, onTick, openDetails, onCancel, onContinue, feedback, isBusy }: ConsentScreenProps) {
  const several = asked.length > 1;
  const noneTicked = several && !asked.some((scope) => ticked.includes(scope.scope));
  return (
    <FlowStep>
      <AppHandshake app={{ name: app.name, logoUrl: app.logoUrl }} />
      <FlowStep.Intro>
        <FlowStep.Heading>
          <AppName app={app} onOpen={openDetails} />
          {held ? m.wantsMoreAccess : m.wantsAccess}
        </FlowStep.Heading>
        <FlowIdentityRow>
          <AccountButton account={account} />
          <AppTag verified={app.verified} />
        </FlowIdentityRow>
      </FlowStep.Intro>
      <ScopeList
        heading={several ? m.chooseWhat(app.name) : m.willBeAbleTo(app.name)}
        label={held ? m.newPermissions : m.permissions}
        scopes={asked.map((scope) => ({ id: scope.scope, title: scope.description, icon: scopeIcon(scope.scope) }))}
        selection={several ? { selected: ticked, onChange: onTick, selectAllLabel: m.selectAll } : null}
      >
        {noneTicked ? <FlowHint isLive>{m.nothingTicked(app.name)}</FlowHint> : null}
      </ScopeList>
      {held ? (
        <FlowDisclosure title={m.alreadyHas(app.name)} icon="shield-check" tone="success" defaultExpanded>
          <ul>
            {(held.length > 0 ? held : [m.basicAccess]).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </FlowDisclosure>
      ) : sharesBasics ? (
        <FlowNotice icon="person">{m.alsoSees(app.name)}</FlowNotice>
      ) : null}
      <FlowAside title={m.trustHeading(app.name)}>
        {m.trust.before}
        <AppPolicies app={app} />
        {m.trust.middle}
        <AppPageLink href={account.settingsUrl}>{m.signInFinePrint.account}</AppPageLink>
        {m.signInFinePrint.after}
      </FlowAside>
      <LeaveFeedback feedback={feedback} />
      <AppActions onCancel={onCancel} onContinue={onContinue} isBusy={isBusy} />
    </FlowStep>
  );
}
