import { useQuery } from '@tanstack/react-query';
import type { AccountDevice } from '@yahel/api-client';
import { AccountDeviceSummary, AccountDisclosure, AccountDisclosures, AccountEmpty, AccountExplain, AccountExplainer, AccountExternalLink, AccountHero, AccountStatus, FlowButton, FlowLink, FlowNotice } from '@yahel/ui';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { say } from '../../toasts';
import { useSecurity } from '../context';
import { useSignOutDevice } from '../devices/device-changes';
import { deviceNameOf, isIphone } from '../devices/devices';
import { SecurityScreen } from '../page';
import { deviceGroupsQuery } from '../queries';
import { placeOf } from '../security';
import { Loading, LoadFailed } from '../states';
import { FIND_SERVICES, FIND_STEPS, finishStep, lastSynced, startOfSteps, toggleStep } from './find';
import type { FindProgress, FindStep } from './find';
import { findMessages as f } from './messages';

/**
 * The steps to find and secure one phone (boards 39 to 43). Yahel can't ring, locate or lock a phone: those steps send
 * the person to the phone maker's service and say so. Signing the phone out is real, after "Confirm it's you".
 */
export function FindPhonePage({ clientId }: { clientId: string }) {
  const { security, account, path } = useSecurity();
  const groups = useQuery(deviceGroupsQuery(security, account));
  const live = groups.data?.flatMap((group) => group.devices).find((device) => device.clientId === clientId) ?? null;
  // Once signed out the phone leaves the list; the page keeps what it knew of it.
  const [known, setKnown] = useState<AccountDevice | null>(null);
  if (live && live !== known) setKnown(live);
  const phone = live ?? known;
  return (
    <SecurityScreen title={f.title} back={path('find')}>
      {phone ? (
        <Steps phone={phone} signedOut={!live} />
      ) : groups.data ? (
        <AccountEmpty icon="phone" title={f.notFoundTitle} action={<FlowLink href={path('find')} variant="quiet">{f.backToList}</FlowLink>}>
          {f.notFoundText}
        </AccountEmpty>
      ) : groups.isPending ? (
        <Loading />
      ) : (
        <LoadFailed onRetry={() => void groups.refetch()} />
      )}
    </SecurityScreen>
  );
}

function Steps({ phone, signedOut }: { phone: AccountDevice; signedOut: boolean }) {
  const { locale, person } = useSecurity();
  const [progress, setProgress] = useState<FindProgress>(startOfSteps);
  const [explained, setExplained] = useState(false);
  const noteId = useId();
  const name = deviceNameOf(phone);
  const signOut = useSignOutDevice(() => name, () => setProgress((now) => ({ open: 'out', done: now.done.includes('out') ? now.done : [...now.done, 'out'] })));
  const finish = (step: FindStep) => setProgress((now) => finishStep(now, step));
  const synced = lastSynced(phone, new Date(), locale);
  return (
    <>
      <AccountDeviceSummary icon="phone" name={name} lines={[placeOf(phone, locale)].filter(Boolean)}>
        {synced ? (
          <span className="ws-acct-inline">
            {f.lastSynced(synced)}
            <AccountExplain label={f.whatIsSynced} icon="help" controls={noteId} isExpanded={explained} onToggle={() => setExplained(!explained)} />
          </span>
        ) : null}
        {signedOut ? (
          <AccountStatus tone="accent" icon="check-circle">
            {f.signedOut}
          </AccountStatus>
        ) : null}
      </AccountDeviceSummary>
      <AccountExplainer id={noteId} isOpen={explained}>
        {f.syncedExplained}
      </AccountExplainer>
      <AccountDisclosures label={f.stepsLabel}>
        {FIND_STEPS.map((step, index) => (
          <AccountDisclosure
            key={step}
            title={titleOf(step, phone)}
            marker={{ step: index + 1, state: progress.done.includes(step) ? 'done' : progress.open === step ? 'current' : 'todo', doneLabel: f.done }}
            isExpanded={progress.open === step}
            onToggle={() => setProgress((now) => toggleStep(now, step))}
            indicator={false}
          >
            {step === 'check' ? <CheckActivity onNoThanks={() => finish('check')} /> : null}
            {step === 'lock' ? <FindAndLock iphone={isIphone(phone)} onNext={() => finish('lock')} /> : null}
            {step === 'call' ? <Next text={f.steps.call.text} onNext={() => finish('call')} /> : null}
            {step === 'out' ? (
              signedOut ? (
                <Next text={f.steps.out.signedOut(name)} onNext={() => finish('out')} />
              ) : phone.current ? (
                <Next text={f.steps.out.thisPhone} onNext={() => finish('out')} />
              ) : (
                <>
                  <p>
                    {f.steps.out.textBefore} <b>{person.email}</b> {f.steps.out.textAfter}
                  </p>
                  {signOut.failure ? <FlowNotice tone="danger">{signOut.failure}</FlowNotice> : null}
                  <div className="ws-acct-actions" data-start>
                    <FlowButton variant="primary" size="small" icon="sign-out" isPending={signOut.isPending} pendingLabel={f.steps.out.signingOut} onPress={() => signOut.send(phone.clientId)}>
                      {f.steps.out.signOut}
                    </FlowButton>
                    <FlowButton variant="quiet" size="small" onPress={() => finish('out')}>
                      {f.noThanks}
                    </FlowButton>
                  </div>
                </>
              )
            ) : null}
            {step === 'network' ? (
              <Network
                onDone={() => {
                  finish('network');
                  say(f.finished);
                }}
              />
            ) : null}
          </AccountDisclosure>
        ))}
      </AccountDisclosures>
    </>
  );
}

const titleOf = (step: FindStep, phone: AccountDevice) =>
  ({ check: f.steps.check.title, lock: f.steps.lock.title(isIphone(phone)), call: f.steps.call.title, out: f.steps.out.title, network: f.steps.network.title })[step];

function Actions({ children }: { children: ReactNode }) {
  return (
    <div className="ws-acct-actions" data-start>
      {children}
    </div>
  );
}

function Next({ text, onNext }: { text: string; onNext: () => void }) {
  return (
    <>
      <p>{text}</p>
      <Actions>
        <FlowButton variant="quiet" size="small" onPress={onNext}>
          {f.nextStep}
        </FlowButton>
      </Actions>
    </>
  );
}

function CheckActivity({ onNoThanks }: { onNoThanks: () => void }) {
  const { path } = useSecurity();
  return (
    <>
      <p>{f.steps.check.text}</p>
      <Actions>
        <FlowLink href={path('activity')} variant="primary" size="small">
          {f.steps.check.review}
        </FlowLink>
        <FlowButton variant="quiet" size="small" onPress={onNoThanks}>
          {f.noThanks}
        </FlowButton>
      </Actions>
    </>
  );
}

/** Yahel can't find or lock a phone: the phone maker's service can, and the step says so. */
function FindAndLock({ iphone, onNext }: { iphone: boolean; onNext: () => void }) {
  const lock = f.steps.lock;
  return (
    <>
      <p>{iphone ? lock.iphoneText : lock.otherText}</p>
      <Actions>
        <AccountExternalLink href={iphone ? FIND_SERVICES.iphone : FIND_SERVICES.other} newTabLabel={f.newTab}>
          {iphone ? lock.iphoneLink : lock.otherLink}
        </AccountExternalLink>
        <FlowButton variant="quiet" size="small" onPress={onNext}>
          {f.nextStep}
        </FlowButton>
      </Actions>
    </>
  );
}

function Network({ onDone }: { onDone: () => void }) {
  return (
    <>
      <div className="ws-acct-inline" data-top>
        <AccountHero icon="phone" />
        <span className="ws-acct-stack">
          <p>{f.steps.network.text}</p>
          <p>{f.steps.network.fraud}</p>
        </span>
      </div>
      <Actions>
        <FlowButton variant="primary" size="small" onPress={onDone}>
          {f.finish}
        </FlowButton>
      </Actions>
    </>
  );
}
