import { createFileRoute } from '@tanstack/react-router';
import { PasskeysPage } from '../../../../features/account/security/passkeys/passkeys-page';

export const Route = createFileRoute('/u/$slot/security/passkeys')({ component: PasskeysPage });
