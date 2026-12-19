import { useQuery } from '@tanstack/react-query';
import type { ApiClient, LinkedApp } from '@yahel/api-client';
import { AccountEmpty, AccountFilter, AccountPage, AccountRow, AccountRows, AccountSearch, AccountTabs, AccountTag, AppInitials, FlowButton } from '@yahel/ui';
import { useEffect, useState } from 'react';
import { appsShown, countsOf, firstTabOf, listOf, productsInUse, productsOf, readsMail, relativeDay } from './linked-apps';
import type { LinkedAppsTab, ProductFilter } from './linked-apps';
import { linkedAppsMessages as m } from './messages';
import { linkedAppsQuery } from './queries';
import { LoadFailed, Loading } from './states';

export interface LinkedAppsPageProps {
  api: ApiClient;
  /** The account the page is for, in the cache's keys. */
  handle: string | null;
  locale: string | null;
  /** An app's own page. */
  appHref: (clientId: string) => string;
  pageTitle: (title: string) => string;
}

/** Every outside app the account let in, by Sign in with Yahel and by access to its data. */
export function LinkedAppsPage({ api, handle, locale, appHref, pageTitle }: LinkedAppsPageProps) {
  const apps = useQuery(linkedAppsQuery(api, handle));
  useEffect(() => {
    document.title = pageTitle(m.title);
  }, [pageTitle]);

  const hasApps = (apps.data?.length ?? 0) > 0;
  return (
    <AccountPage title={m.title} lede={hasApps ? m.lede : undefined}>
      {apps.data ? hasApps ? <AppLists apps={apps.data} locale={locale} appHref={appHref} /> : <AccountEmpty icon="apps" title={m.emptyTitle}>{m.emptyLede}</AccountEmpty> : null}
      {apps.isError && !apps.data ? <LoadFailed title={m.loadFailedTitle} onRetry={() => void apps.refetch()} /> : null}
      {apps.isPending ? <Loading /> : null}
    </AccountPage>
  );
}

function AppLists({ apps, locale, appHref }: { apps: readonly LinkedApp[]; locale: string | null; appHref: (clientId: string) => string }) {
  const counts = countsOf(apps);
  const [chosen, setTab] = useState<LinkedAppsTab>(() => firstTabOf(counts));
  const [product, setProduct] = useState<ProductFilter>('all');
  const [search, setSearch] = useState('');
  // A tab emptied by a removal gives way to the other.
  const tab = counts[chosen] > 0 ? chosen : firstTabOf(counts);
  const shown = appsShown(apps, { tab, product, search }, locale ?? undefined);
  const products = productsInUse(apps);
  const now = new Date();

  return (
    <>
      <AccountSearch label={m.searchLabel} placeholder={m.searchPlaceholder} value={search} onChange={setSearch} />
      <AccountTabs
        label={m.tabsLabel}
        tabs={[
          { id: 'signIn', label: m.tabs.signIn(counts.signIn), isDisabled: counts.signIn === 0 },
          { id: 'data', label: m.tabs.data(counts.data), isDisabled: counts.data === 0 },
        ]}
        selected={tab}
        onSelect={setTab}
      >
        {tab === 'data' ? (
          <AccountFilter label={m.filterLabel} choices={[{ id: 'all', label: m.everything }, ...products.map((id) => ({ id, label: m.products[id] }))]} selected={product} onSelect={setProduct} />
        ) : null}
        <p className="ws-acct-note">{m.tabNotes[tab]}</p>
        {shown.length ? (
          <AccountRows label={m.tabsLabel}>
            {shown.map((app) => (
              <AccountRow
                key={app.clientId}
                href={appHref(app.clientId)}
                tile={<AppInitials name={app.name} id={app.clientId} />}
                title={app.name}
                detail={tab === 'data' ? m.accessTo(listOf(productsOf(app).map((id) => m.products[id]), locale)) : app.lastUsedAt ? m.lastUsed(relativeDay(app.lastUsedAt, now, locale)) : m.notUsedYet}
                tags={
                  readsMail(app) || !app.verified ? (
                    <>
                      {readsMail(app) ? <AccountTag tone="danger">{m.readsEmail}</AccountTag> : null}
                      {app.verified ? null : <AccountTag tone="warning">{m.notVerified}</AccountTag>}
                    </>
                  ) : null
                }
              />
            ))}
          </AccountRows>
        ) : (
          <div className="ws-acct-card ws-acct-nomatch" role="status">
            <p className="ws-acct-note">{m.noMatch}</p>
            <FlowButton variant="link" onPress={() => (setSearch(''), setProduct('all'))}>
              {m.clear}
            </FlowButton>
          </div>
        )}
      </AccountTabs>
    </>
  );
}
