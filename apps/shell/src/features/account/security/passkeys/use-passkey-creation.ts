import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { PasskeyCreationOptions } from '@yahel/api-client';
import { passkeyRegistrationOf } from '@yahel/api-client';
import { CHALLENGE_FRESH_FOR, browserPasskeyEnvironment, createPasskey, isConfirmRequired, isExistingPasskey, passkeyPlaceOf } from '@yahel/auth';
import type { PasskeyPlace } from '@yahel/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGuardedChange } from '../confirm';
import { useSecurity } from '../context';
import { securityKey } from '../queries';
import { passkeyNameOf } from '../security';
import { useOnePress } from '../states';

/** Where the create dialog is: boards 52 (intro), 54 (another device), 55 (a security key), 60 (one here already), 56 (made). */
export type CreateStep = 'intro' | 'other' | 'key' | 'exists' | 'made';

/** A challenge is fetched again this long after the last, so one with time left is ready for the press. */
const REFRESH_EVERY = CHALLENGE_FRESH_FOR - 10_000;

/**
 * Creating a passkey. "Create a passkey" on the page fetches the server's challenge first, which needs "Confirm it's you"
 * (with a second step while 2-Step Verification is on): when it does, the person goes to confirm, and back here the
 * challenge is fetched by itself and the dialog opens. The device's prompt then opens inside the press of the dialog's
 * action, with the challenge already in hand (some browsers allow it nowhere else); one is fetched again while the
 * dialog stays open, so it is never stale.
 */
export function usePasskeyCreation({ secondStep, thisDeviceName, securityKeyName }: { secondStep: boolean; thisDeviceName: string | null; securityKeyName: string }) {
  const { api, account, person } = useSecurity();
  const queryClient = useQueryClient();
  const environment = useMemo(() => browserPasskeyEnvironment(), []);
  const supported = environment.supported && environment.credentials !== undefined;
  const registration = useMemo(() => passkeyRegistrationOf(api), [api]);
  const challenge = useRef<{ options: PasskeyCreationOptions; at: number } | null>(null);
  // The step stays when the dialog closes, so it closes as it was drawn.
  const [step, setStep] = useState<CreateStep>('intro');
  const [isOpen, setOpen] = useState(false);
  const [made, setMade] = useState<PasskeyPlace | null>(null);

  const keep = useCallback((options: PasskeyCreationOptions) => {
    challenge.current = { options, at: Date.now() };
  }, []);
  const prepare = useCallback(() => {
    registration.beginForAccount().then(keep, () => undefined);
  }, [registration, keep]);

  const begin = useGuardedChange<undefined, PasskeyCreationOptions>({
    change: 'passkey-add',
    secondStep,
    run: () => registration.beginForAccount(),
    onSuccess: (options) => {
      begin.reset();
      keep(options);
      setStep('intro');
      setOpen(true);
    },
  });

  const waitingForDevice = isOpen && (step === 'intro' || step === 'other' || step === 'key');
  useEffect(() => {
    if (!waitingForDevice) return;
    const timer = setInterval(prepare, REFRESH_EVERY);
    return () => clearInterval(timer);
  }, [waitingForDevice, prepare]);

  const press = useOnePress();
  const create = useMutation({
    gcTime: 0,
    mutationFn: async (place: PasskeyPlace) => {
      const ready = challenge.current && Date.now() - challenge.current.at < CHALLENGE_FRESH_FOR ? challenge.current.options : null;
      challenge.current = null;
      let saved = false;
      try {
        const options = ready ?? (await registration.beginForAccount());
        const result = await createPasskey(options, { address: person.email, name: person.name }, passkeyPlaceOf(environment, place));
        if (result.status !== 'created') return null;
        const name = place === 'this-device' ? passkeyNameOf(thisDeviceName ?? '') : place === 'security-key' ? securityKeyName : null;
        await registration.finish(result.challengeToken, result.attestation, name ?? undefined);
        saved = true;
        return place;
      } finally {
        // A challenge is used once: the next try needs a new one.
        if (!saved) prepare();
      }
    },
    onSuccess: async (place) => {
      if (!place) return;
      setMade(place);
      setStep('made');
      await queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
    },
    onError: (error) => {
      if (isExistingPasskey(error)) {
        create.reset();
        setStep('exists');
      } else if (isConfirmRequired(error)) {
        // The confirm ran out while the dialog was open: confirm again, and the dialog opens again on the way back.
        create.reset();
        setOpen(false);
        begin.send(undefined);
      }
    },
  });

  return {
    supported,
    step,
    isOpen,
    /** Where the last passkey was made. */
    made,
    /** "Create a passkey" on the page. */
    start: () => begin.send(undefined),
    isStarting: begin.isPending,
    startError: begin.error,
    /** Moves the dialog to another step, or closes it (`null`). */
    go: (next: CreateStep | null) => {
      create.reset();
      if (next) setStep(next);
      setOpen(next !== null);
    },
    /** Opens the device's prompt to make the passkey in `place`. Call from the press. */
    create: (place: PasskeyPlace) => press(() => create.mutateAsync(place)),
    isCreating: create.isPending,
    createError: create.error,
  };
}
