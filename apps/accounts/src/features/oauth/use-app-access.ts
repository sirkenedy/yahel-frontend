import type { ApiClient } from '@yahel/api-client';
import { useState } from 'react';
import { useFlowRequest } from '../../flow/use-flow-request';
import { describeAppAccessFailure } from './feedback';
import { followAppAddress } from './redirect';

/** Which way the person is leaving for the app: let in, or turned away. Set from the press until the browser goes. */
export type Leaving = 'approve' | 'deny' | null;

/**
 * Approving and refusing an app's request. Either one ends in the app's own address, which the browser follows
 * only when it is a web address. A second press while one runs is ignored.
 */
export function useAppAccess(api: ApiClient, requestId: string) {
  const [leaving, setLeaving] = useState<Leaving>(null);
  // Which was pressed last, so its failure is the one told.
  const [last, setLast] = useState<Exclude<Leaving, null>>('approve');

  const approve = useFlowRequest({
    visit: 0,
    scope: 'flow',
    describe: describeAppAccessFailure,
    run: async (scopes: string[]) => followAppAddress((await api.oauth.approve(requestId, { scopes })).redirectTo),
    onFailed: () => setLeaving(null),
  });

  const deny = useFlowRequest({
    visit: 0,
    scope: 'flow',
    describe: describeAppAccessFailure,
    run: async () => followAppAddress((await api.oauth.deny(requestId)).redirectTo),
    onFailed: () => setLeaving(null),
  });

  return {
    leaving,
    feedback: last === 'approve' ? approve.feedback : deny.feedback,
    approve: (scopes: string[]) => {
      if (!approve.start(scopes)) return;
      setLast('approve');
      setLeaving('approve');
    },
    deny: () => {
      if (!deny.start()) return;
      setLast('deny');
      setLeaving('deny');
    },
  };
}
