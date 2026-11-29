import { ConsoleCard, ConsoleDialog, ConsolePanel, FlowButton, FlowLink, FlowNotice, FlowSwitch, FlowTextField } from '@yahel/ui';
import { useState } from 'react';
import { securityMessages as m } from './messages';

export interface UserSecurityProps {
  name: string;
  organisation: string;
  slot: string;
  /** Opens the reset password dialog. */
  onReset: () => void;
}

const NotShared = () => <span className="user-empty">{m.notShared}</span>;

/**
 * The Security tab as designed. No endpoint tells an administrator someone else's password age, 2-step state,
 * keys, recovery details, devices or connected apps, so each section says so and its actions are off.
 */
export function UserSecurity({ name, organisation, slot, onReset }: UserSecurityProps) {
  const [open, setOpen] = useState<'backup' | 'recovery' | null>(null);
  const close = () => setOpen(null);
  return (
    <div className="user-tab">
      <FlowNotice tone="info">{m.later}</FlowNotice>
      <div className="ws-console-cards">
        <ConsoleCard title={m.password} icon="key">
          <NotShared />
          <p className="ws-console-person__text">
            <span>{m.resetTitle}</span>
            <span className="ws-console-person__sub">{m.resetBody}</span>
          </p>
          <div className="user-actions">
            <FlowButton size="small" isDisabled aria-describedby="sec-reset-why" onPress={onReset}>
              {m.reset}
            </FlowButton>
          </div>
          <p id="sec-reset-why" className="ws-console-note">
            {m.resetWhy}
          </p>
          <div className="user-switch-row">
            <span>{m.askNew}</span>
            <FlowSwitch label={m.askNew} isSelected={false} isDisabled describedBy="sec-ask-why" />
          </div>
          <p id="sec-ask-why" className="ws-console-note">
            {m.askWhy}
          </p>
        </ConsoleCard>
        <ConsoleCard title={m.twoStep} icon="shield-outline" action={<FlowLink href={`/u/${slot}/later/twoStep`} variant="link">{m.twoStepRule}</FlowLink>}>
          <NotShared />
          <div className="user-subsection">
            <p className="ws-console-person__text">
              <span>{m.backup}</span>
              <span className="ws-console-person__sub">{m.backupBody(name)}</span>
            </p>
            <div className="user-actions">
              <FlowButton size="small" isDisabled aria-describedby="sec-backup-why" onPress={() => setOpen('backup')}>
                {m.getBackup}
              </FlowButton>
            </div>
            <p id="sec-backup-why" className="ws-console-note">
              {m.backupWhy}
            </p>
          </div>
        </ConsoleCard>
        <ConsoleCard title={m.keys} icon="passkey">
          <NotShared />
        </ConsoleCard>
        <ConsoleCard title={m.recovery} icon="person" action={<FlowButton variant="link" onPress={() => setOpen('recovery')}>{m.edit}</FlowButton>}>
          <p className="ws-console-muted">{m.recoveryBody}</p>
          <dl className="ws-console-facts">
            <div>
              <dt>{m.recoveryEmail}</dt>
              <dd>
                <NotShared />
              </dd>
            </div>
            <div>
              <dt>{m.recoveryPhone}</dt>
              <dd>
                <NotShared />
              </dd>
            </div>
          </dl>
        </ConsoleCard>
        <ConsoleCard title={m.extra} icon="alert">
          <p className="ws-console-muted">{m.extraBody}</p>
          <p className="ws-console-person__text">
            <span>{m.skip(name)}</span>
            <span className="ws-console-person__sub">{m.skipBody}</span>
          </p>
          <div className="user-actions">
            <FlowButton size="small" isDisabled aria-describedby="sec-allow-why">
              {m.allow}
            </FlowButton>
          </div>
          <p id="sec-allow-why" className="ws-console-note">
            {m.allowWhy}
          </p>
        </ConsoleCard>
        <ConsoleCard title={m.devices} icon="phone">
          <NotShared />
          <div className="user-actions">
            <FlowButton size="small" isDisabled aria-describedby="sec-signout-why">
              {m.signOut}
            </FlowButton>
          </div>
          <p id="sec-signout-why" className="ws-console-note">
            {m.signOutWhy}
          </p>
        </ConsoleCard>
        <ConsoleCard title={m.apps} icon="grid">
          <p className="ws-console-muted">{m.appsBody(name)}</p>
          <NotShared />
        </ConsoleCard>
      </div>
      <ConsoleDialog
        isOpen={open === 'backup'}
        onOpenChange={(isOpen) => (isOpen ? undefined : close())}
        role="dialog"
        title={m.backupTitle(name)}
        lede={m.backupLede}
        closeLabel={m.close}
        actions={
          <FlowButton variant="quiet" onPress={close}>
            {m.done}
          </FlowButton>
        }
      >
        <FlowNotice tone="info">{m.later}</FlowNotice>
      </ConsoleDialog>
      <ConsolePanel
        isOpen={open === 'recovery'}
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
