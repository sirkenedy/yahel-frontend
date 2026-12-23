import { createFileRoute } from '@tanstack/react-router';
import { TwoStepPage } from '../../../../../features/account/security/two-step/two-step-page';

export const Route = createFileRoute('/u/$slot/security/two-step/')({ component: TwoStepPage });
