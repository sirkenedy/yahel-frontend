import { useQuery } from '@tanstack/react-query';
import type { ApiClient, LinkedAppDetail, LinkedAppPart } from '@yahel/api-client';
import { AccountAlert, AccountCard, AccountDialog, AccountExternalLink, AccountFacts, AccountPage, AppTile, FlowButton, FlowTag } from '@yahel/ui';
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
  /** Back to the list, once nothing of the app is left, if the person is still on the app's page. */
  toList: () => void;
  pageTitle: (title: string) => string;
}

// "Keep access", by account and app, for this page session only: the backend has nowhere to keep it yet.
const kept = new Set<string>();
const keptKey = (handle: string | null, clientId: string) => `${handle ?? ''} ${clientId}`;

/** One linked app: when it was let in, what it can do, who makes it, and the ways to take its access away. */
export function LinkedAppPage({ api, handle, locale, clientId, listHref, toList, pageTitle }: LinkedAppPageProps) {
  const app = useQuery(linkedAppQuery(api, handle, clientId));
  const name = app.data?.name;
  useEffect(() => {
    if (name) document.title = pageTitle(name);
  }, [name, pageTitle]);

  // An app the server no longer knows for this account is gone, whatever an earlier answer said.
  if (isNotLinked(app.error)) {
    return (
      <AccountPage title={m.title} back={{ href: listHref, label: m.back }}>
        <NotLinked listHref={listHref} />
      </AccountPage>
    );
  }
  if (app.data) return <AppDetails api={api} handle={handle} app={app.data} locale={locale} listHref={listHref} toList={toList} />;
  return (
    <AccountPage title={m.title} back={{ href: listHref, label: m.back }}>
      {app.isPending ? <Loading /> : <LoadFailed title={m.appFailedTitle} onRetry={() => void app.refetch()} />}
    </AccountPage>
  );
}

interface AppDetailsProps {
  api: ApiClient;
  handle: string | null;
  app: LinkedAppDetail;
  locale: string | null;
  listHref: string;
  toList: () => void;
}

function AppDetails({ api, handle, app, locale, listHref, toList }: AppDetailsProps) {
  const [asking, setAsking] = useState<LinkedAppPart | null>(null);
  // Bumped when the control that had focus goes away, so focus moves to the page's title rather than the page body.
  const [refocus, setRefocus] = useState(0);
  const [review, setReview] = useState(() => needsReview(app) && !kept.has(keptKey(handle, app.clientId)));
  const remove = useRemoveLinkedApp(api, handle, (anythingLeft) => {
    setAsking(null);
    if (anythingLeft) setRefocus((count) => count + 1);
    else toList();
  });
  const now = new Date();
  const website = webAddressOf(app.about.website);
  const privacy = webAddressOf(app.about.privacyPolicyUrl);
  const ask = (part: LinkedAppPart) => {
    remove.reset();
    setAsking(part);
  };
  const dialogs: Record<LinkedAppPart, { title: string; text: string; confirm: string; pending: string }> = {
    signIn: { title: m.stopTitle, text: m.stopText(app.name), confirm: m.stopConfirm, pending: m.stopping },
    data: { title: m.accessTitle(app.name), text: m.accessText(app.name), confirm: m.removeAccess, pending: m.removing },
    all: { title: m.allTitle(app.name), text: m.allText, confirm: m.removeAllConfirm, pending: m.removing },
  };
  const dialog = dialogs[asking ?? 'all'];

  return (
    <AccountPage title={app.name} back={{ href: listHref, label: m.back }} tile={<AppTile name={app.name} toneKey={app.clientId} size="small" />} focusKey={refocus}>
      {review && app.dataAccess.length ? (
        <AccountAlert
          title={m.reviewTitle}
          actions={
            <>
              <FlowButton
                variant="quiet"
                onPress={() => {
                  kept.add(keptKey(handle, app.clientId));
                  setReview(false);
                  setRefocus((count) => count + 1);
                  say(m.kept(app.name));
                }}
              >
                {m.keepAccess}
              </FlowButton>
              <FlowButton variant="primary" onPress={() => ask('data')}>
                {m.removeAccess}
              </FlowButton>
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
          <FlowButton variant="quiet" icon="leave" onPress={() => ask('signIn')}>
            {m.stopSignIn}
          </FlowButton>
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
                  {access.product === 'mail' ? <FlowTag tone="danger">{m.restricted}</FlowTag> : null}
                </div>
              )),
            )}
          </div>
          <FlowButton variant="destructive" icon="close" onPress={() => ask('data')}>
            {m.removeAccess}
          </FlowButton>
        </AccountCard>
      ) : null}
      <AccountCard title={m.aboutTitle}>
        <AccountFacts
          items={[
            ...(app.about.developerEmail ? [{ term: m.madeBy, value: app.about.developerEmail, wide: true }] : []),
            ...(website ? [{ term: m.website, value: new URL(website).host, mono: true }] : []),
            { term: m.verifiedBy, value: app.verified ? <FlowTag tone="success">{m.verified}</FlowTag> : <FlowTag tone="warning">{m.notVerified}</FlowTag> },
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
        <div className="ws-acct-foot">
          <FlowButton variant="destructive" icon="trash" onPress={() => ask('all')}>
            {m.removeAll}
          </FlowButton>
        </div>
      ) : null}
      <AccountDialog
        isOpen={asking !== null}
        onClose={() => setAsking(null)}
        title={dialog.title}
        closeLabel={m.close}
        cancelLabel={m.cancel}
        confirmLabel={dialog.confirm}
        pendingLabel={dialog.pending}
        isPending={remove.isPending}
        error={remove.isError ? m.removeFailed(app.name) : null}
        retryLabel={m.tryAgain}
        onConfirm={() => asking && remove.mutate({ app, part: asking })}
      >
        {dialog.text}
      </AccountDialog>
    </AccountPage>
  );
}
