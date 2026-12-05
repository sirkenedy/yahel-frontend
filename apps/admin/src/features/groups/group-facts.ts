import type { WorkspaceGroup } from '@yahel/api-client';

export const isSecurity = (group: Pick<WorkspaceGroup, 'labels'>) => group.labels.includes('security');
