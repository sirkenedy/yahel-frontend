import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { LinkedApp } from '@yahel/api-client';
import { AccountDialog, AccountItem, AccountStatus, AccountTiles, AppTile, FlowButton, FlowLink, FlowNotice } from '@yahel/ui';
import { useState } from 'react';
import { listOf, productsOf } from '../../linked-apps/linked-apps';
import { linkedAppsMessages as la } from '../../linked-apps/messages';
import { linkedAppsKey } from '../../linked-apps/queries';
import { useRemoveLinkedApp } from '../../linked-apps/use-remove-linked-app';
import { say } from '../../toasts';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { failureText } from '../page';
import { securityKey } from '../queries';
import { isTooMany } from '../security';
import { appsWithData, isRisky } from './checkup';
import { checkupMessages as c } from './messages';

/**
 * The checkup's linked apps (board 77): those that can see data, with "Remove access" (as Linked apps removes it) and,
 * for one not reviewed yet, "Looks fine".
 */
export function CheckupApps({ apps }: { apps: readonly LinkedApp[] }) {
  const { api, security, account, locale, linkedAppsPath } = useSecurity();
  const queryClient = useQueryClient();
  const [removing, setRemoving] = useState<LinkedApp | null>(null);
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false }), queryClient.invalidateQueries({ queryKey: linkedAppsKey(account) })]);
  const remove = useRemoveLinkedApp(api, account, () => {
    setRemoving(null);
    void refresh();
  });
  const review = useMutation({
    mutationFn: (app: LinkedApp) => security.reviewLinkedApp(app.clientId),
    onSuccess: async (_, app) => {
      await refresh();
      say(la.kept(app.name));
    },
  });
  const withData = appsWithData(apps);
  return (
    <>
      <p>{c.apps.intro}</p>
      {review.error ? <FlowNotice tone="danger">{failureText(review.error, isTooMany)}</FlowNotice> : null}
      {withData.length ? (
        <AccountTiles label={c.apps.title}>
          {withData.map((app) => (
            <AccountItem
              key={app.clientId}
              title={
                <span className="ws-acct-inline">
                  <AppTile name={app.name} toneKey={app.clientId} size="row" />
                  {app.name}
                </span>
              }
              detail={
                <>
                  {la.accessTo(listOf(productsOf(app).map((product) => la.products[product]), locale))}
                  {isRisky(app) ? <AccountStatus tone="warning" icon="warning">{c.apps.readsEmail}</AccountStatus> : null}
                </>
              }
              action={
                <span className="ws-acct-inline">
                  <FlowLink href={`${linkedAppsPath}/${encodeURIComponent(app.clientId)}`} variant="round" icon="info" aria-label={c.apps.about(app.name)}>
                    {null}
                  </FlowLink>
                  {app.needsReview ? (
                    <FlowButton variant="quiet" size="small" isPending={review.isPending && review.variables?.clientId === app.clientId} onPress={() => !review.isPending && review.mutate(app)}>
                      {c.apps.looksFine}
                    </FlowButton>
                  ) : null}
                  <FlowButton
                    variant="quiet"
                    size="small"
                    onPress={() => {
                      remove.reset();
                      setRemoving(app);
                    }}
                  >
                    {la.removeAccess}
                  </FlowButton>
                </span>
              }
            />
          ))}
        </AccountTiles>
      ) : (
        <p className="ws-acct-note">{c.apps.empty}</p>
      )}
      <FlowLink href={linkedAppsPath} arrow>
        {c.apps.seeAll}
      </FlowLink>
      <AccountDialog
        isOpen={removing !== null}
        onClose={() => setRemoving(null)}
        title={removing ? la.accessTitle(removing.name) : ''}
        closeLabel={m.close}
        cancelLabel={m.cancel}
        confirmLabel={la.removeAccess}
        pendingLabel={la.removing}
        isPending={remove.isPending}
        error={remove.isError && removing ? la.removeFailed(removing.name) : null}
        retryLabel={m.tryAgain}
        onConfirm={() => removing && remove.mutate({ app: removing, part: 'data' })}
      >
        <p>{removing ? la.accessText(removing.name) : null}</p>
      </AccountDialog>
    </>
  );
}
