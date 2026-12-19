import { useQuery } from '@tanstack/react-query';
import type { ApiClient, LinkedAppDetail, LinkedAppPart } from '@yahel/api-client';
import { AccountAlert, AccountButton, AccountCard, AccountDialog, AccountExternalLink, AccountFacts, AccountPage, AccountTag, AppInitials } from '@yahel/ui';
import { useEffect, useState } from 'react';
import { say } from '../../flow/toasts';
import { webAddressOf } from '../../flow/web-address';
import { capitalised, dayOf, idleFor, needsReview, relativeDay } from './linked-apps';
import { linkedAppsMessages as m } from './messages';
import { isNotLinked, linkedAppQuery } from './queries';
import { LoadFailed, Loading, NotLinked } from './states';
import { useRemoveLinkedApp } from './use-remove-linked-app';

export interface LinkedAppPageProps {
  api: ApiClient;
  handle: string | null;
  locale: string | null;
  clientId: string;
  listHref: string;
  /** Back to the list, when nothing of the app is left. */
  toList: () => void;
  pageTitle: (title: string) => string;
}

// Kept for this page session only: the backend has nowhere to keep it yet.
const kept = new Set<string>();

/** One linked app: when it was let in, what it can do, who makes it, and the ways to take its access away. */
export function LinkedAppPage({ api, handle, locale, clientId, listHref, toList, pageTitle }: LinkedAppPageProps) {
  const app = useQuery(linkedAppQuery(api, handle, clientId));
  const remove = useRemoveLinkedApp(api, handle, toList);
  const name = app.data?.name;
  useEffect(() => {
    if (name) document.title = pageTitle(name);
  }, [name, pageTitle]);

  if (app.data) return <AppDetails app={app.data} locale={locale} listHref={listHref} onRemove={(part) => remove(app.data, part)} />;
  return (
    <AccountPage title={m.title} back={{ href: listHref, label: m.back }}>
      {app.isPending ? <Loading /> : isNotLinked(app.error) ? <NotLinked listHref={listHref} /> : <LoadFailed title={m.appFailedTitle} onRetry={() => void app.refetch()} />}
    </AccountPage>
  );
}

interface AppDetailsProps {
  app: LinkedAppDetail;
  locale: string | null;
  listHref: string;
  onRemove: (part: LinkedAppPart) => void;
}

function AppDetails({ app, locale, listHref, onRemove }: AppDetailsProps) {
  const [asking, setAsking] = useState<LinkedAppPart | null>(null);
  const [review, setReview] = useState(() => needsReview(app) && !kept.has(app.clientId));
  const now = new Date();
  const website = webAddressOf(app.about.website);
  const privacy = webAddressOf(app.about.privacyPolicyUrl);
  const confirm = (part: LinkedAppPart) => {
    setAsking(null);
    onRemove(part);
  };
  const dialogs: Record<LinkedAppPart, { title: string; text: string; confirm: string }> = {
    signIn: { title: m.stopTitle, text: m.stopText(app.name), confirm: m.confirm },
    data: { title: m.accessTitle(app.name), text: m.accessText(app.name), confirm: m.removeAccess },
    all: { title: m.allTitle(app.name), text: m.allText, confirm: m.removeAllConfirm },
  };
  const dialog = dialogs[asking ?? 'all'];

  return (
    <AccountPage title={app.name} back={{ href: listHref, label: m.back }} tile={<AppInitials name={app.name} id={app.clientId} size="large" />}>
      {review && app.dataAccess.length ? (
        <AccountAlert
          title={m.reviewTitle}
          actions={
            <>
              <AccountButton
                onPress={() => {
                  kept.add(app.clientId);
                  setReview(false);
                  say(m.kept(app.name));
                }}
              >
                {m.keepAccess}
              </AccountButton>
              <AccountButton variant="primary" onPress={() => setAsking('data')}>
                {m.removeAccess}
              </AccountButton>
            </>
          }
        >
          {m.review(app.name, idleFor(app.lastUsedAt, now, locale))}
        </AccountAlert>
      ) : null}
      {app.signIn ? (
        <AccountCard title={m.signInTitle}>
          <p>{m.signInText(app.name)}</p>
          <AccountFacts
            items={[
              { term: m.since, value: dayOf(app.signIn.since, locale) },
              { term: m.lastUsedTerm, value: app.lastUsedAt ? capitalised(relativeDay(app.lastUsedAt, now, locale), locale) : m.notUsedYet },
            ]}
          />
          <AccountButton icon="leave" onPress={() => setAsking('signIn')}>
            {m.stopSignIn}
          </AccountButton>
        </AccountCard>
      ) : null}
      {app.dataAccess.length ? (
        <AccountCard title={m.dataTitle} aside={m.whatItCanDo(app.name)}>
          <div>
            {app.dataAccess.flatMap((access) =>
              access.scopes.map((scope) => (
                <div key={scope} className="ws-acct-scope">
                  <span>
                    <b>{m.scopes[scope] ?? scope}</b>
                    <span className="ws-acct-note">{m.products[access.product]}</span>
                  </span>
                  {access.product === 'mail' ? <AccountTag tone="danger">{m.restricted}</AccountTag> : null}
                </div>
              )),
            )}
          </div>
          <AccountButton variant="danger" icon="close" onPress={() => setAsking('data')}>
            {m.removeAccess}
          </AccountButton>
        </AccountCard>
      ) : null}
      <AccountCard title={m.aboutTitle}>
        <AccountFacts
          items={[
            ...(app.about.developerEmail ? [{ term: m.madeBy, value: app.about.developerEmail }] : []),
            ...(website ? [{ term: m.website, value: new URL(website).host, mono: true }] : []),
            { term: m.verifiedBy, value: app.verified ? <AccountTag tone="success">{m.verified}</AccountTag> : <AccountTag tone="warning">{m.notVerified}</AccountTag> },
          ]}
        />
        {privacy ? (
          <div className="ws-acct-links">
            <AccountExternalLink href={privacy} newTabLabel={m.newTab}>
              {m.privacyPolicy}
            </AccountExternalLink>
          </div>
        ) : null}
      </AccountCard>
      {app.signIn && app.dataAccess.length ? (
        <div>
          <AccountButton variant="danger" icon="trash" onPress={() => setAsking('all')}>
            {m.removeAll}
          </AccountButton>
        </div>
      ) : null}
      <AccountDialog isOpen={asking !== null} onClose={() => setAsking(null)} title={dialog.title} closeLabel={m.close} cancelLabel={m.cancel} confirmLabel={dialog.confirm} onConfirm={() => asking && confirm(asking)}>
        {dialog.text}
      </AccountDialog>
    </AccountPage>
  );
}
