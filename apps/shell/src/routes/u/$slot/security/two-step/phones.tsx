import { createFileRoute } from '@tanstack/react-router';
import { TwoStepPhonesPage } from '../../../../../features/account/security/phones/two-step-phones-page';

export const Route = createFileRoute('/u/$slot/security/two-step/phones')({ component: TwoStepPhonesPage });
