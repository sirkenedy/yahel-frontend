import { FlowButton, FlowEndActions, FlowErrorCode, FlowIdentityRow, FlowStateIcon, FlowStep } from '@yahel/ui';
import { appAccessMessages as m } from '../messages';
import { AccountButton } from './parts';
import type { AccountFacts, AppFacts } from './parts';

/** Screen 13: the account's organisation hasn't approved the app. Asking an administrator for it comes later (2d). */
export function BlockedScreen({ app, account }: { app: AppFacts; account: AccountFacts }) {
  return (
    <FlowStep>
      <FlowStateIcon tone="danger" icon="blocked" />
      <FlowStep.Intro>
        <FlowStep.Heading>{m.blockedHeading(account.organisation, app.name)}</FlowStep.Heading>
        <FlowIdentityRow>
          <AccountButton account={account} />
        </FlowIdentityRow>
      </FlowStep.Intro>
      <FlowStep.Body>
        <FlowStep.Lede>{m.blockedLede(account.organisation, app.name)}</FlowStep.Lede>
        <FlowErrorCode label={m.errorCode} code="admin_policy_enforced" />
      </FlowStep.Body>
      <FlowEndActions>
        <FlowButton variant="quiet" onPress={account.chooseAnother}>
          {m.useAnotherAccount}
        </FlowButton>
      </FlowEndActions>
    </FlowStep>
  );
}
