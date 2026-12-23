import { createFileRoute } from '@tanstack/react-router';
import { RecoveryPhonePage } from '../../../../features/account/security/recovery/recovery-phone-page';

export const Route = createFileRoute('/u/$slot/security/recovery-phone')({ component: RecoveryPhonePage });
