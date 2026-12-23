import { createFileRoute } from '@tanstack/react-router';
import { PromptPage } from '../../../../../features/account/security/prompt/prompt-page';

export const Route = createFileRoute('/u/$slot/security/two-step/prompt')({ component: PromptPage });
