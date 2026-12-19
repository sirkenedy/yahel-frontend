import { useQueryClient } from '@tanstack/react-query';
import type { ApiClient, LinkedApp, LinkedAppDetail, LinkedAppPart } from '@yahel/api-client';
import { dismissToast, say } from '../../flow/toasts';
import { without } from './linked-apps';
import { linkedAppQuery, linkedAppsKey, linkedAppsQuery } from './queries';
import { holdRemoval, sendRemovalNow } from './removals';
import { linkedAppsMessages as m } from './messages';

/**
 * Takes `part` away from an app. The page changes at once and a toast offers Undo; the request is sent only when the
 * toast's time is up, the toast is closed, or the page is left. Undo puts everything back and sends nothing; a failure
 * puts everything back and says so. `onGone` runs when nothing of the app is left, before the page changes.
 */
export function useRemoveLinkedApp(api: ApiClient, handle: string | null, onGone: () => void) {
  const queryClient = useQueryClient();
  return (app: LinkedApp, part: LinkedAppPart) => {
    const listKey = linkedAppsQuery(api, handle).queryKey;
    const appKey = linkedAppQuery(api, handle, app.clientId).queryKey;
    const before = { list: queryClient.getQueryData(listKey), app: queryClient.getQueryData(appKey) };
    const restore = () => {
      queryClient.setQueryData(listKey, before.list);
      queryClient.setQueryData(appKey, before.app);
    };
    const left = without(app, part);
    if (!left) onGone();
    queryClient.setQueryData(listKey, (list) => (left ? list?.map((known) => (known.clientId === app.clientId ? { ...known, ...left } : known)) : list?.filter((known) => known.clientId !== app.clientId)));
    if (left) queryClient.setQueryData(appKey, (detail): LinkedAppDetail | undefined => detail && { ...detail, ...left });

    let toast = 0;
    const undo = holdRemoval({
      send: (keepalive) => {
        dismissToast(toast);
        api.linkedApps.remove(app.clientId, part, { keepalive }).then(
          () => void queryClient.invalidateQueries({ queryKey: linkedAppsKey(handle) }),
          () => {
            restore();
            say(m.removeFailed(app.name), 'danger');
          },
        );
      },
      restore: () => {
        dismissToast(toast);
        restore();
      },
    });
    toast = say(m.removed[part](app.name), 'success', { label: m.undo, onPress: undo, onDismiss: () => sendRemovalNow() });
  };
}
