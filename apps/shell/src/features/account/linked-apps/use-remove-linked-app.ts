import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import type { ApiClient, LinkedApp, LinkedAppDetail, LinkedAppPart } from '@yahel/api-client';
import { refreshSecurity } from '../security/queries';
import { say } from '../toasts';
import { without } from './linked-apps';
import { linkedAppsMessages as m } from './messages';
import { linkedAppsKey } from './queries';

/**
 * Brings the cache in line with a removal the server has made. Reads under way are cancelled first, so none of them
 * writes the old answer back. Resolves whether anything of the app is left.
 */
export async function settleRemoval(queryClient: QueryClient, account: string, app: LinkedApp, part: LinkedAppPart) {
  const listKey = [...linkedAppsKey(account), 'list'];
  const appKey = [...linkedAppsKey(account), 'app', app.clientId];
  await queryClient.cancelQueries({ queryKey: linkedAppsKey(account) });
  const left = without(app, part);
  queryClient.setQueryData<LinkedApp[]>(listKey, (list) => (left ? list?.map((known) => (known.clientId === app.clientId ? { ...known, ...left } : known)) : list?.filter((known) => known.clientId !== app.clientId)));
  if (left) queryClient.setQueryData<LinkedAppDetail>(appKey, (detail) => detail && { ...detail, ...left });
  else queryClient.removeQueries({ queryKey: appKey, exact: true });
  void queryClient.invalidateQueries({ queryKey: listKey, exact: true });
  return left !== null;
}

/**
 * Takes `part` away from an app, at once: the server is asked, and only when it has answered does the page change and
 * say so. `onRemoved` hears whether anything of the app is left. A failure leaves the page as it was, for the dialog to tell.
 */
export function useRemoveLinkedApp(api: ApiClient, account: string, onRemoved: (anythingLeft: boolean) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ app, part }: { app: LinkedApp; part: LinkedAppPart }) => api.linkedApps.remove(app.clientId, part),
    onSuccess: async (_, { app, part }) => {
      const anythingLeft = await settleRemoval(queryClient, account, app, part);
      // The checkup and the summary's recommendations count the apps that can see data.
      void refreshSecurity(queryClient, account);
      say(m.removed[part](app.name));
      onRemoved(anythingLeft);
    },
  });
}
