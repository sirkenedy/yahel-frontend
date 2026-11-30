import { ConsoleCard, ConsoleColumns, ConsolePanel, FlowButton, FlowLink, FlowNotice, FlowSwitch, FlowTextField } from '@yahel/ui';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { securityMessages as m } from './messages';

export interface UserSecurityProps {
  name: string;
  organisation: string;
  slot: string;
}

/** A row of a card as the board draws it: what it is on the left, its one control on the right. */
function Row({ title, body, small, line, children }: { title: string; body: string; small?: boolean; line?: boolean; children: ReactNode }) {
  return (
    <div className={line ? 'user-row user-row--line' : 'user-row'}>
      <span className="user-row__text">
        <span className="user-row__title">{title}</span>
        <span className="user-row__body" data-small={small || undefined}>
          {body}
        </span>
      </span>
      {children}
    </div>
  );
}

/** A button the API can't serve yet: drawn as designed, off, with its reason read out rather than shown. */
export function OffButton({ label, reason, icon }: { label: string; reason: string; icon?: 'sign-out' }) {
  const id = useId();
  return (
    <>
      <FlowButton variant="quiet" icon={icon} isDisabled aria-describedby={id}>
        {label}
      </FlowButton>
      <span id={id} className="ws-console-hidden">
        {reason}
      </span>
    </>
  );
}

/**
 * The Security tab as designed. No endpoint tells an administrator someone else's password age, 2-step state,
 * keys, recovery details, devices or connected apps, so each card says so where the board puts that value, and
 * its actions are off.
 */
export function UserSecurity({ name, organisation, slot }: UserSecurityProps) {
  const [recovery, setRecovery] = useState(false);
  const askId = useId();
  const close = () => setRecovery(false);
  return (
    <div className="user-tab">
      <ConsoleColumns
        start={
          <>
            <ConsoleCard title={m.password} subtitle={m.notShared} icon="key">
              <Row title={m.resetTitle} body={m.resetBody}>
                <OffButton label={m.reset} reason={m.resetWhy} />
              </Row>
              <Row title={m.askNew} body={m.notShared} small line>
                <FlowSwitch label={m.askNew} isSelected={false} isDisabled describedBy={askId} />
                <span id={askId} className="ws-console-hidden">
                  {m.askWhy}
                </span>
              </Row>
            </ConsoleCard>
            <ConsoleCard title={m.twoStep} subtitle={m.notShared} icon="shield-outline">
              <div className="user-twostep">
                <span className="user-empty">{m.notShared}</span>
                <FlowLink href={`/u/${slot}/later/twoStep`} variant="link">
                  {m.twoStepRule}
                </FlowLink>
              </div>
              <Row title={m.backup} body={m.backupBody(name)}>
                <OffButton label={m.getBackup} reason={m.backupWhy} />
              </Row>
            </ConsoleCard>
            <ConsoleCard title={m.keys} subtitle={m.notShared} icon="lock">
              {null}
            </ConsoleCard>
            <ConsoleCard title={m.recovery} subtitle={m.recoveryBody} icon="history" action={<FlowButton variant="link" onPress={() => setRecovery(true)}>{m.edit}</FlowButton>}>
              <dl className="ws-console-facts">
                <div>
                  <dt>{m.recoveryEmail}</dt>
                  <dd data-empty>{m.notShared}</dd>
                </div>
                <div>
                  <dt>{m.recoveryPhone}</dt>
                  <dd data-empty>{m.notShared}</dd>
                </div>
              </dl>
            </ConsoleCard>
          </>
        }
        end={
          <>
            <ConsoleCard title={m.extra} subtitle={m.extraBody} icon="shield-outline">
              <Row title={m.skip(name)} body={m.skipBody}>
                <OffButton label={m.allow} reason={m.allowWhy} />
              </Row>
            </ConsoleCard>
            <ConsoleCard title={m.devices} subtitle={m.notShared} icon="phone">
              <div className="user-actions">
                <OffButton label={m.signOut} reason={m.signOutWhy} icon="sign-out" />
              </div>
            </ConsoleCard>
            <ConsoleCard title={m.apps} subtitle={m.appsBody(name)} icon="people-outline">
              {null}
            </ConsoleCard>
          </>
        }
      />
      <ConsolePanel
        isOpen={recovery}
        onOpenChange={(isOpen) => (isOpen ? undefined : close())}
        title={m.recoveryTitle(name)}
        lede={m.recoveryLede(name)}
        closeLabel={m.close}
        actions={
          <>
            <FlowButton variant="quiet" onPress={close}>
              {m.cancel}
            </FlowButton>
            <FlowButton variant="primary" isDisabled>
              {m.save}
            </FlowButton>
          </>
        }
      >
        <FlowNotice tone="info">{m.later}</FlowNotice>
        <FlowTextField label={m.recoveryEmail} help={m.recoveryEmailHelp(organisation)} value="" isDisabled />
        <FlowTextField label={m.recoveryPhone} help={m.recoveryPhoneHelp} value="" isDisabled />
      </ConsolePanel>
    </div>
  );
}
