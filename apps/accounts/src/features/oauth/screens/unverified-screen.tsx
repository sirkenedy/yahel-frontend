import { FlowButton, FlowEndActions, FlowIdentityRow, FlowNotice, FlowStateIcon, FlowStep } from '@yahel/ui';
import { useState } from 'react';
import type { Feedback } from '../../../flow/feedback';
import { appAccessMessages as m } from '../messages';
import { AccountButton, LeaveFeedback } from './parts';
import type { AccountFacts, AppFacts } from './parts';

export interface UnverifiedScreenProps {
  app: AppFacts;
  account: AccountFacts;
  developer: string | null;
  /** What the app asks for, in a few words: "your mail". */
  example: string | null;
  onUnsafe: () => void;
  onSafety: () => void;
  feedback: Feedback | null;
  isBusy: boolean;
}

/** Screens 09 and 10: Yahel hasn't checked the app. The way on is behind Advanced; the primary action leaves. */
export function UnverifiedScreen({ app, account, developer, example, onUnsafe, onSafety, feedback, isBusy }: UnverifiedScreenProps) {
  const [advanced, setAdvanced] = useState(false);
  return (
    <FlowStep>
      <FlowStateIcon tone="danger" icon="warning" />
      <FlowStep.Intro>
        <FlowStep.Heading>{m.unverifiedHeading}</FlowStep.Heading>
        <FlowIdentityRow>
          <AccountButton account={account} />
        </FlowIdentityRow>
      </FlowStep.Intro>
      <FlowStep.Lede>
        {m.unverified.asking(app.name, example)}
        {developer ? (
          <>
            {m.unverified.untilDeveloper}
            <strong data-blurtext>{developer}</strong>
            {m.unverified.hasItChecked}
          </>
        ) : (
          m.unverified.noDeveloper
        )}
      </FlowStep.Lede>
      {advanced ? (
        <FlowNotice
          tone="danger"
          actions={
            <FlowButton variant="link" onPress={onUnsafe} isDisabled={isBusy} arrow>
              {m.goUnsafe(app.name)}
            </FlowButton>
          }
        >
          {m.unverifiedWarning}
        </FlowNotice>
      ) : null}
      <LeaveFeedback feedback={feedback} />
      <FlowEndActions spread>
        <FlowButton variant="link" onPress={() => setAdvanced(!advanced)} aria-expanded={advanced}>
          {advanced ? m.hideDetails : m.advanced}
        </FlowButton>
        <FlowButton variant="primary" onPress={onSafety} isDisabled={isBusy}>
          {m.backToSafety}
        </FlowButton>
      </FlowEndActions>
    </FlowStep>
  );
}
