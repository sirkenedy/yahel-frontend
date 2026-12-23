import { createFileRoute } from '@tanstack/react-router';
import { FindPage } from '../../../../../features/account/security/find/find-page';

export const Route = createFileRoute('/u/$slot/security/find/')({ component: FindPage });
