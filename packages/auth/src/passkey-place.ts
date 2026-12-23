import type { PasskeyCreationEnvironment } from './passkey-registration';

/**
 * Where to make a passkey, when the person chose: this device, a phone or tablet reached by its camera (the browser shows
 * the QR code), or a security key. Without one, the browser offers every way it has.
 */
export type PasskeyPlace = 'this-device' | 'other-device' | 'security-key';

const placeOptions = {
  'this-device': { attachment: 'platform', hints: ['client-device'] },
  'other-device': { attachment: 'cross-platform', hints: ['hybrid'] },
  'security-key': { attachment: 'cross-platform', hints: ['security-key'] },
} as const;

/**
 * The browser, asked to make passkeys only in `place` (`authenticatorAttachment`, and `hints` from WebAuthn level 3, which
 * browsers without it ignore). Kept apart from `createPasskey` so the sign-up flows don't load it.
 */
export function passkeyPlaceOf(environment: PasskeyCreationEnvironment, place: PasskeyPlace): PasskeyCreationEnvironment {
  const { credentials } = environment;
  if (!credentials) return environment;
  const { attachment, hints } = placeOptions[place];
  return {
    ...environment,
    credentials: {
      create: (options) => {
        const publicKey = options?.publicKey;
        if (!publicKey) return credentials.create(options);
        const placed = { ...publicKey, authenticatorSelection: { ...publicKey.authenticatorSelection, authenticatorAttachment: attachment }, hints };
        return credentials.create({ ...options, publicKey: placed });
      },
    },
  };
}
