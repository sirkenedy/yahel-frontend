import { FlowDisclosure, FlowErrorCode, FlowFactList, FlowStateIcon, FlowStep } from '@yahel/ui';
import { useEffect } from 'react';
import { appAccessMessages as m } from './messages';

export interface InvalidRequestProps {
  /** The error the authorize endpoint named: `invalid_client`, `redirect_uri_mismatch`. */
  error: string | null;
  /** What the app sent, shown as plain text and never followed: the developer wrote it and Yahel hasn't checked it. */
  clientId: string | null;
  redirectUri: string | null;
}

const KNOWN = ['redirect_uri_mismatch', 'invalid_client'] as const;
type KnownError = (typeof KNOWN)[number];
const isKnown = (error: string | null): error is KnownError => KNOWN.includes(error as KnownError);

/** Screen 16: the app's request names an app or a return address Yahel doesn't know, so nothing can go back to it. */
export function InvalidRequest({ error, clientId, redirectUri }: InvalidRequestProps) {
  useEffect(() => {
    document.title = m.pageTitle(m.invalidHeading);
  }, []);
  const facts = [
    ...(clientId ? [{ label: m.clientIdLabel, value: clientId, isCode: true }] : []),
    ...(redirectUri ? [{ label: m.redirectUriLabel, value: redirectUri, isCode: true }] : []),
  ];
  return (
    <FlowStep>
      <FlowStateIcon tone="danger" icon="alert" />
      <FlowStep.Intro>
        <FlowStep.Heading>{m.invalidHeading}</FlowStep.Heading>
        <FlowStep.Lede>{m.invalidLede}</FlowStep.Lede>
        <FlowStep.Note>{m.invalidHint}</FlowStep.Note>
        {isKnown(error) ? <FlowErrorCode label={m.errorCode} code={error} /> : null}
      </FlowStep.Intro>
      <FlowDisclosure title={m.errorDetails}>
        <p>{m.errorExplained[isKnown(error) ? error : 'other']}</p>
        {facts.length > 0 ? (
          <>
            <FlowStep.Note>{m.requestDetails}</FlowStep.Note>
            <FlowFactList items={facts} />
          </>
        ) : null}
      </FlowDisclosure>
    </FlowStep>
  );
}
