import { createFileRoute } from '@tanstack/react-router';
import { ActivityPage } from '../../../../../features/account/security/activity/activity-page';

export const Route = createFileRoute('/u/$slot/security/activity/')({ component: ActivityPage });
