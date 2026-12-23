import { createFileRoute } from '@tanstack/react-router';
import { PasswordPage } from '../../../../features/account/security/password/password-page';

export const Route = createFileRoute('/u/$slot/security/password')({ component: PasswordPage });
