import { createFileRoute } from '@tanstack/react-router';
import { AuthenticatorPage } from '../../../../../features/account/security/authenticator/authenticator-page';

export const Route = createFileRoute('/u/$slot/security/two-step/authenticator')({ component: AuthenticatorPage });
