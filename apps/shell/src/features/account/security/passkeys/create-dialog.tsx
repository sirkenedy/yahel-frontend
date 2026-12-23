import { isConfirmRequired } from '@yahel/auth';
import { AccountDialog, AccountIllustration, FlowButton } from '@yahel/ui';
import type { ComponentProps } from 'react';
import { securityMessages as m } from '../messages';
import { passkeysMessages as p } from './messages';
import type { AroundName } from './messages';
import type { usePasskeyCreation } from './use-passkey-creation';

/** Words with a name in bold between them. */
const Named = ({ around: [before, after], name }: { around: AroundName; name: string }) => (
  <>
    {before}
    <b>{name}</b>
    {after}
  </>
);

export interface CreateDialogProps {
  creation: ReturnType<typeof usePasskeyCreation>;
  /** This device's name, as the account's devices list it; "this device" when it isn't known. */
  deviceName: string;
  hasPassword: boolean;
  /** "Done" on "Passkey created": `where` is what it was made on, for "You're all set!". */
  onDone: (where: string) => void;
}

/** Boards 52 to 56 and 60: creating a passkey here, on another device or on a security key. The device's own prompt is the browser's. */
export function CreateDialog({ creation, deviceName, hasPassword, onDone }: CreateDialogProps) {
  const { step, isOpen, made, go, create, isCreating, createError } = creation;
  const madeOn = made === 'this-device' || !made ? deviceName : p.madeOn[made];
  const failure = createError && !isConfirmRequired(createError) ? p.createFailed : null;
  const close = () => go(null);
  const useAnother = (
    <FlowButton variant="quiet" onPress={() => go('other')} isDisabled={isCreating}>
      {p.useAnother}
    </FlowButton>
  );
  const back = (to: 'intro' | 'other') => (
    <FlowButton variant="quiet" onPress={() => go(to)} isDisabled={isCreating}>
      {m.back}
    </FlowButton>
  );
  const shared = { isOpen, onClose: close, role: 'dialog', closeLabel: m.close, tone: 'primary', isPending: isCreating, pendingLabel: p.waiting, error: failure, retryLabel: m.tryAgain } as const;
  const steps: Record<typeof step, Omit<ComponentProps<typeof AccountDialog>, keyof typeof shared>> = {
    intro: {
      title: p.introTitle,
      cancelLabel: m.cancel,
      secondary: useAnother,
      confirmLabel: p.create,
      onConfirm: () => create('this-device'),
      children: (
        <>
          <AccountIllustration name="passkey" />
          <p>{hasPassword ? p.introText : p.introTextNoPassword}</p>
          <p className="ws-acct-note">
            <Named around={p.savedOn} name={deviceName} />
          </p>
        </>
      ),
    },
    other: {
      title: p.otherTitle,
      leading: back('intro'),
      cancelLabel: m.cancel,
      confirmLabel: p.continue,
      onConfirm: () => create('other-device'),
      children: (
        <>
          <p>
            <b>{p.otherHeading}</b>
          </p>
          <p className="ws-acct-note">{p.otherText}</p>
          <FlowButton variant="link" icon="key" onPress={() => go('key')} isDisabled={isCreating}>
            {p.useKey}
          </FlowButton>
        </>
      ),
    },
    key: {
      title: p.keyTitle,
      leading: back('other'),
      cancelLabel: m.cancel,
      confirmLabel: p.continue,
      onConfirm: () => create('security-key'),
      children: (
        <>
          <p>
            <b>{p.keyHeading}</b>
          </p>
          <p className="ws-acct-note">{p.keyText}</p>
        </>
      ),
    },
    exists: {
      title: p.existsTitle,
      secondary: useAnother,
      confirmLabel: p.ok,
      onConfirm: close,
      children: (
        <>
          <AccountIllustration name="passkey" />
          <p>
            <Named around={p.exists} name={deviceName} />
          </p>
          <p className="ws-acct-note">{p.existsMore}</p>
        </>
      ),
    },
    made: {
      title: p.madeTitle,
      confirmLabel: m.done,
      onConfirm: () => {
        close();
        onDone(madeOn);
      },
      children: (
        <p>
          <Named around={hasPassword ? p.made : p.madeNoPassword} name={madeOn} />
        </p>
      ),
    },
  };
  // Each step is its own dialog, so focus starts on its first control and its title is read out, as on opening.
  return <AccountDialog key={step} {...shared} {...steps[step]} />;
}
