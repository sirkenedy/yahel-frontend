import type { OAuthRequest } from '@yahel/api-client';
import { AppHandshake, FlowFinePrint } from '@yahel/ui';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { AppDetails } from './app-details';
import { appAccessMessages as m } from './messages';
import { appFactsOf, monthOf } from './screen';
import { webAddressOf } from '../../flow/web-address';
import { AppName, AppPolicies } from './screens/parts';

/** What sign-in shows of an outside app while the person picks an account (screens 01 and 02). */
export interface AppIntro {
  /** The app's tile beside Yahel's, above the heading. */
  handshake: ReactNode;
  /** "to continue to Kanban Cloud", the name opening the app's details. */
  lede: ReactNode;
  /** "Before you use Kanban Cloud, you can read its privacy policy and terms of service." */
  note: ReactNode;
  /** The app's details, opened from its name; rendered once beside the steps. */
  details: ReactNode;
}

/** The parts of sign-in that name an outside app, or `null` for one of our own apps or before the request is known. */
export function useAppIntro(request: OAuthRequest | undefined): AppIntro | null {
  const [detailsOpen, setDetailsOpen] = useState(false);
  if (!request || request.app.firstParty) return null;
  const app = appFactsOf(request);
  return {
    handshake: <AppHandshake app={{ name: app.name }} />,
    lede: (
      <>
        {m.continueTo}
        <AppName app={app} onOpen={() => setDetailsOpen(true)} />
      </>
    ),
    note: (
      <FlowFinePrint>
        {m.chooserPolicy.before(app.name)}
        <AppPolicies app={app} />
        {m.chooserPolicy.after}
      </FlowFinePrint>
    ),
    details: (
      <AppDetails
        app={app}
        developer={request.app.developerEmail ?? null}
        website={webAddressOf(request.app.website)}
        since={monthOf(request.app.since)}
        isOpen={detailsOpen}
        onOpenChange={setDetailsOpen}
      />
    ),
  };
}
