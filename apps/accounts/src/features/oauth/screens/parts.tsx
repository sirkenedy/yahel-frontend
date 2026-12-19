import { AccountChip, AppNameButton, FlowButton, FlowEndActions, FlowNotice, FlowStep, FlowTag } from '@yahel/ui';
import type { AccountKind } from '@yahel/ui';
import type { Feedback } from '../../../flow/feedback';
import { appAccessMessages as m } from '../messages';

/** The app as the screens show it: its name, its tile, whether Yahel checked it, and its own pages. */
export interface AppFacts {
  name: string;
  logoUrl: string | null;
  verified: boolean;
  privacyUrl: string | null;
  termsUrl: string | null;
}

/** Whose account the screens are about, and the way to pick another. */
export interface AccountFacts {
  email: string;
  initials: string | null;
  kind: AccountKind;
  /** The account's organisation, for a work account. */
  organisation: string | null;
  /** The account's own settings, where an app's access can be removed. */
  settingsUrl: string;
  chooseAnother: () => void;
}

export function AppTag({ verified }: { verified: boolean }) {
  return verified ? (
    <FlowTag tone="success" icon="shield-check">
      {m.checked}
    </FlowTag>
  ) : (
    <FlowTag tone="danger" icon="warning">
      {m.notChecked}
    </FlowTag>
  );
}

export function AccountButton({ account }: { account: AccountFacts }) {
  return <AccountChip email={account.email} initials={account.initials} kind={account.kind} onPress={account.chooseAnother} label={m.chipLabel(account.email)} />;
}

/** The app's name as a link that opens its details. */
export function AppName({ app, onOpen }: { app: AppFacts; onOpen: () => void }) {
  return <AppNameButton onPress={onOpen}>{app.name}</AppNameButton>;
}

/** A link to one of the app's own pages, opened beside this one; its words alone when the app gave no address. */
export function AppPageLink({ href, children }: { href: string | null; children: string }) {
  return href ? (
    <FlowStep.NoteLink href={href} newTabLabel={m.newTab}>
      {children}
    </FlowStep.NoteLink>
  ) : (
    <>{children}</>
  );
}

/** "privacy policy and terms of service", each a link to the app's own page. */
export function AppPolicies({ app }: { app: AppFacts }) {
  return (
    <>
      <AppPageLink href={app.privacyUrl}>{m.chooserPolicy.privacy}</AppPageLink>
      {m.chooserPolicy.and}
      <AppPageLink href={app.termsUrl}>{m.chooserPolicy.terms}</AppPageLink>
    </>
  );
}

/** What went wrong with the last press, above the actions. */
export function LeaveFeedback({ feedback }: { feedback: Feedback | null }) {
  return feedback?.place === 'banner' ? <FlowNotice tone={feedback.tone} title={feedback.title}>{feedback.text}</FlowNotice> : null;
}

export interface AppActionsProps {
  onCancel: () => void;
  onContinue: () => void;
  isBusy: boolean;
  continueLabel?: string;
}

/** Cancel and Continue at the end of a consent screen. */
export function AppActions({ onCancel, onContinue, isBusy, continueLabel = m.continue }: AppActionsProps) {
  return (
    <FlowEndActions>
      <FlowButton variant="quiet" onPress={onCancel} isDisabled={isBusy}>
        {m.cancel}
      </FlowButton>
      <FlowButton variant="primary" onPress={onContinue} isDisabled={isBusy}>
        {continueLabel}
      </FlowButton>
    </FlowEndActions>
  );
}

