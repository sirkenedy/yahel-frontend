import { createFileRoute } from '@tanstack/react-router';
import { BackupCodesPage } from '../../../../../features/account/security/backup-codes/backup-codes-page';

export const Route = createFileRoute('/u/$slot/security/two-step/backup-codes')({ component: BackupCodesPage });
