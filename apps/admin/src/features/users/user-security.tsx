import type { WorkspaceMemberDetails } from '@yahel/api-client';
import { ConsoleCard, ConsoleColumns, ConsolePanel, FlowButton, FlowLink, FlowNotice, FlowSwitch, FlowTextField, StatusTag } from '@yahel/ui';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { securityMessages as m } from './messages';
import { whenOf } from './people';
import type { useMemberChange } from './user-actions';

export interface UserSecurityProps {
  name: string;
  organisation: string;
  slot: string;
  member: WorkspaceMemberDetails;
  /** Why the password, sign-ins and the switch can't be changed for this person (yourself, the owner), or `null`. */
  guard: string | null;
  /** Why the password can't be reset (also someone who hasn't signed in yet), or `null`. */
  resetGuard: string | null;
  run: ReturnType<typeof useMemberChange>;
  onReset: () => void;
  onSignOut: () => void;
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

/** A button that may be off for a reason the board doesn't show: the reason is read out rather than shown. */
export function OffButton({ label, reason }: { label: string; reason: string }) {
  const id = useId();
  return (
    <>
      <FlowButton variant="quiet" isDisabled aria-describedby={id}>
        {label}
      </FlowButton>
      <span id={id} className="ws-console-hidden">
        {reason}
      </span>
    </>
  );
}

/**
 * The Security tab as designed: the password's age, its reset and the new-password switch, the 2-step state, and
 * signing out everywhere. Keys, recovery details, devices and connected apps have no endpoint yet, so each card
 * says so where the board puts that value, and its actions are off.
 */
export function UserSecurity({ name, organisation, slot, member, guard, resetGuard, run, onReset, onSignOut }: UserSecurityProps) {
  const [recovery, setRecovery] = useState(false);
  const askId = useId();
  const resetId = useId();
  const signOutId = useId();
  const close = () => setRecovery(false);
  const changed = whenOf(member.security.passwordChangedAt);
  const asking = run.isPending && run.variables?.kind === 'askNew' ? run.variables.on : member.security.requirePasswordChange;
  const { twoStep } = member;
  const methods = (twoStep.methods ?? []).map((method) => m.methods[method]).join(' · ');
  return (
    <div className="user-tab">
      <ConsoleColumns
        start={
          <>
            <ConsoleCard title={m.password} subtitle={changed ? m.lastChanged(changed) : m.notShared} icon="key">
              <Row title={m.resetTitle} body={m.resetBody}>
                <FlowButton variant="quiet" onPress={onReset} isDisabled={!!resetGuard} aria-describedby={resetGuard ? resetId : undefined}>
                  {m.reset}
                </FlowButton>
                {resetGuard ? (
                  <span id={resetId} className="ws-console-hidden">
                    {resetGuard}
                  </span>
                ) : null}
              </Row>
              <Row title={m.askNew} body={asking ? m.askOn : m.askOff} small line>
                <FlowSwitch label={m.askNew} isSelected={asking} onChange={(on) => run.mutate({ kind: 'askNew', on })} isDisabled={!!guard || run.isPending} describedBy={guard ? askId : undefined} />
                {guard ? (
                  <span id={askId} className="ws-console-hidden">
                    {guard}
                  </span>
                ) : null}
              </Row>
            </ConsoleCard>
            <ConsoleCard title={m.twoStep} subtitle={twoStep.required ? m.required(organisation) : m.notRequired(organisation)} icon="shield-outline">
              <div className="user-twostep">
                <StatusTag tone={twoStep.enrolled ? 'success' : 'warning'}>{twoStep.enrolled ? m.on : m.off}</StatusTag>
                {twoStep.enrolled && methods ? <span className="user-range">{methods}</span> : null}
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
                <FlowButton variant="quiet" icon="sign-out" onPress={onSignOut} isDisabled={!!guard || run.isPending} aria-describedby={guard ? signOutId : undefined}>
                  {m.signOut}
                </FlowButton>
                {guard ? (
                  <span id={signOutId} className="ws-console-hidden">
                    {guard}
                  </span>
                ) : null}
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
