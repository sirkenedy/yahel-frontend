import { AppHandshake, FlowFinePrint, FlowIdentityRow, FlowShareList, FlowStep } from '@yahel/ui';
import type { Feedback } from '../../../flow/feedback';
import { appAccessMessages as m } from '../messages';
import { AccountButton, AppActions, AppName, AppPageLink, AppPolicies, AppTag, LeaveFeedback } from './parts';
import type { AccountFacts, AppFacts } from './parts';

export interface SignInScreenProps {
  app: AppFacts;
  account: AccountFacts;
  /** What basic sign-in shares, from the scopes the app named. */
  shares: { profile: boolean; email: boolean; language: string | null };
  openDetails: () => void;
  onCancel: () => void;
  onContinue: () => void;
  feedback: Feedback | null;
  isBusy: boolean;
}

/** Screen 03: the app asks only to know who the person is; nothing to tick. */
export function SignInScreen({ app, account, shares, openDetails, onCancel, onContinue, feedback, isBusy }: SignInScreenProps) {
  const items = [
    ...(shares.profile ? [{ icon: 'person' as const, text: m.shareName }] : []),
    ...(shares.email ? [{ icon: 'mail' as const, text: <span data-blurtext>{m.shareEmail(account.email)}</span> }] : []),
    ...(shares.profile && shares.language ? [{ icon: 'globe' as const, text: m.shareLanguage(shares.language) }] : []),
  ];
  return (
    <FlowStep>
      <AppHandshake app={{ name: app.name, logoUrl: app.logoUrl }} />
      <FlowStep.Intro>
        <FlowStep.Heading>
          {m.signInHeading}
          <AppName app={app} onOpen={openDetails} />
        </FlowStep.Heading>
        <FlowIdentityRow>
          <AccountButton account={account} />
          <AppTag verified={app.verified} />
        </FlowIdentityRow>
      </FlowStep.Intro>
      {items.length > 0 ? <FlowShareList intro={m.sharesIntro(app.name)} items={items} /> : null}
      <FlowFinePrint>
        {m.signInFinePrint.before(app.name)}
        <AppPolicies app={app} />
        {m.signInFinePrint.middle}
        <AppPageLink href={account.settingsUrl}>{m.signInFinePrint.account}</AppPageLink>
        {m.signInFinePrint.after}
      </FlowFinePrint>
      <LeaveFeedback feedback={feedback} />
      <AppActions onCancel={onCancel} onContinue={onContinue} isBusy={isBusy} />
    </FlowStep>
  );
}
