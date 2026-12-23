import { createFileRoute } from '@tanstack/react-router';
import { DevicesPage } from '../../../../../features/account/security/devices/devices-page';

export const Route = createFileRoute('/u/$slot/security/devices/')({ component: DevicesPage });
