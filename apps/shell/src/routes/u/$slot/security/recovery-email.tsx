import { createFileRoute } from '@tanstack/react-router';
import { RecoveryEmailPage } from '../../../../features/account/security/recovery/recovery-email-page';

export const Route = createFileRoute('/u/$slot/security/recovery-email')({ component: RecoveryEmailPage });
