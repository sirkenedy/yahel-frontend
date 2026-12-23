import { createFlowStore } from '../../flow/flow-store';
import { initialConfirmState, reduce } from './machine';

/** The "Confirm it's you" flow's state for one challenge. */
export const createConfirmStore = () => createFlowStore(initialConfirmState, reduce);

export type ConfirmStore = ReturnType<typeof createConfirmStore>;
