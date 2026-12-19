import { AppHandshake, FlowStep } from '@yahel/ui';
import type { ReactNode } from 'react';
import { appAccessMessages as m } from '../messages';
import type { AppFacts } from './parts';

/** Screen 07: on the way back to the app, let in or turned away. */
export function LeavingScreen({ app, denied, children }: { app: AppFacts; denied: boolean; children?: ReactNode }) {
  return (
    <FlowStep>
      <AppHandshake app={{ name: app.name, logoUrl: app.logoUrl }} isWaiting />
      <FlowStep.Intro>
        <FlowStep.Heading>{denied ? m.goingBack(app.name) : m.signingIn(app.name)}</FlowStep.Heading>
        <FlowStep.Lede>
          <span role="status">{denied ? m.goingBackLede : m.signingInLede}</span>
        </FlowStep.Lede>
      </FlowStep.Intro>
      {children}
    </FlowStep>
  );
}
