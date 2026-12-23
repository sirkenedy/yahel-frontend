import { createFileRoute } from '@tanstack/react-router';
import { SecurityPage } from '../../../../features/account/security/overview/security-page';

export const Route = createFileRoute('/u/$slot/security/')({ component: SecurityPage });
