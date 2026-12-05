import { useQuery } from '@tanstack/react-query';
import type { AdminDashboard, BillingSummary } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { AccountFace, ConsoleBanner, ConsoleCard, ConsoleFacts, ConsolePage, FlowButton, FlowIcon, FlowLink, FlowNotice, StatusTag } from '@yahel/ui';
import { useId } from 'react';
import { useStore } from 'zustand';
import { homeMessages as m } from './messages';
import { dashboardQuery, workspaceQuery } from './queries';

export interface HomePageProps {
  session: AdminSession;
  tenantId: string;
  /** The workspace's name from the session's context, shown until the workspace itself answers. */
  name: string;
  slot: string;
}

type SetupItem = AdminDashboard['setup']['items'][number];
type StepId = SetupItem['id'];

const minutes: Record<StepId, number> = { account: 0, verify_domain: 5, switch_on_mail: 5, add_team: 5, protect_mail: 10 };

/**
 * The billing card's two lines: the trial or plan, then the plan and seats. During a trial, and once it ends, the plan
 * named is the one being trialled; `plan` stays free until a payment. A price and a payment date aren't sent yet.
 */
const billingLines = (billing: BillingSummary) => {
  const trial = billing.status === 'trialing' || billing.status === 'trial_ended';
  const plan = m.plans[(trial ? billing.trial.plan : null) ?? billing.plan];
  const seats = m.seats(billing.seats.used, billing.seats.limit);
  if (billing.status === 'trialing') return { title: m.trialLeft(billing.trial.daysLeft), body: m.trialLine(plan, seats) };
  if (billing.status === 'trial_ended') return { title: m.trialEnded, body: m.trialLine(plan, seats) };
  return { title: plan, body: m.planLine(seats) };
};

/** Admin's home: the next step, the setup checklist, and a card each for users, the domain, billing and security. */
export function HomePage({ session, tenantId, name, slot }: HomePageProps) {
  const me = useStore(session.store, (state) => state.profile);
  const workspace = useQuery(workspaceQuery(session, tenantId));
  const dashboard = useQuery(dashboardQuery(session, tenantId));
  const organisation = workspace.data?.displayName || name;
  const firstName = me?.firstName?.trim();

  return (
    <ConsolePage
      leading={
        <span className="home-mark" aria-hidden="true">
          {organisation.trim()[0]?.toUpperCase()}
        </span>
      }
      title={firstName ? m.welcome(firstName) : m.welcomeBack}
      lede={m.subtitle(organisation, dashboard.data?.primaryDomain?.domain ?? null)}
    >
      {dashboard.isPending ? (
        <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />
      ) : dashboard.isError ? (
        <FlowNotice
          tone="danger"
          actions={
            <FlowButton
              onPress={() => {
                void dashboard.refetch();
                void workspace.refetch();
              }}
            >
              {m.tryAgain}
            </FlowButton>
          }
        >
          {m.failed}
        </FlowNotice>
      ) : (
        <HomeBody data={dashboard.data} organisation={organisation} slot={slot} />
      )}
    </ConsolePage>
  );
}

function HomeBody({ data, organisation, slot }: { data: AdminDashboard; organisation: string; slot: string }) {
  const { setup, people, primaryDomain: primary, twoStep } = data;
  const mailWhy = useId();
  const shown = primary?.domain ?? m.yourDomain;
  const verified = primary?.ownership === 'verified';
  const setupHref = `/u/${slot}/setup`;
  const domainsHref = `/u/${slot}/domains`;
  // Switching on mail is offered only once the server counts it as a step; until then it is "Coming soon", not next.
  const mailNext = verified && setup.items.some((item) => item.id === 'switch_on_mail' && item.available && !item.done);
  const left = setup.items.filter((item) => item.available && !item.done);
  const complete = left.length === 0;
  const billing = billingLines(data.billing);

  const stepWords = (id: StepId) => {
    switch (id) {
      case 'account':
        return { title: m.steps.account.title, detail: m.steps.account.detail };
      case 'verify_domain':
        return { title: m.steps.verify.title, detail: m.steps.verify.detail(shown) };
      case 'switch_on_mail':
        return { title: m.steps.mail.title, detail: m.steps.mail.detail(shown) };
      case 'add_team':
        return { title: m.steps.team.title, detail: m.steps.team.detail(people.total) };
      case 'protect_mail':
        return { title: m.steps.protect.title, detail: m.steps.protect.detail };
    }
  };
  const stepAction = (item: SetupItem) => {
    if (item.done) return null;
    if (item.id === 'verify_domain' && item.available) {
      return (
        <FlowLink href={primary ? setupHref : domainsHref} variant="quiet" size="small">
          {primary ? m.verify : m.addDomainAction}
        </FlowLink>
      );
    }
    if (item.id === 'switch_on_mail' && mailNext) {
      return (
        <FlowButton variant="quiet" size="small" isDisabled aria-describedby={mailWhy}>
          {m.mailStep}
        </FlowButton>
      );
    }
    return null;
  };

  return (
    <>
      {primary && !verified ? (
        <ConsoleBanner
          size="large"
          icon="sparkle"
          title={m.verifyTitle(primary.domain)}
          action={
            <FlowLink href={setupHref} variant="primary">
              {m.verifyAction}
            </FlowLink>
          }
        >
          {m.verifyText(primary.domain)}
        </ConsoleBanner>
      ) : mailNext && primary ? (
        <ConsoleBanner
          size="large"
          icon="sparkle"
          title={m.mailTitle(primary.domain)}
          action={
            <FlowButton variant="primary" isDisabled aria-describedby={mailWhy}>
              {m.mailAction}
            </FlowButton>
          }
        >
          {m.mailText}
        </ConsoleBanner>
      ) : !primary ? (
        <ConsoleBanner
          size="large"
          icon="sparkle"
          title={m.addDomainTitle}
          action={
            <FlowLink href={domainsHref} variant="primary">
              {m.addDomainAction}
            </FlowLink>
          }
        >
          {m.addDomainText}
        </ConsoleBanner>
      ) : null}
      <section className="ws-console-card home-card" aria-labelledby="home-checklist">
        <div className="ws-console-card__head home-checklist__head">
          <span className="home-progress" role="img" aria-label={m.progressLabel(setup.done, setup.available)}>
            <svg viewBox="0 0 52 52" aria-hidden="true">
              <circle className="home-progress__track" cx="26" cy="26" r="22" />
              <circle className="home-progress__arc" cx="26" cy="26" r="22" pathLength={100} strokeDasharray={`${setup.available ? (setup.done / setup.available) * 100 : 0} 100`} />
            </svg>
            <span aria-hidden="true">{m.progressShort(setup.done, setup.available)}</span>
          </span>
          <span className="home-checklist__titles">
            <h2 id="home-checklist" className="home-checklist__title-main">
              {complete ? m.checklistDone : m.checklistTitle(organisation)}
            </h2>
            <span className="home-checklist__left">{complete ? m.checklistAllDone : m.checklistLeft(left.length, left.reduce((sum, item) => sum + minutes[item.id], 0))}</span>
          </span>
        </div>
        <ol className="home-checklist" aria-label={m.checklistLabel}>
          {setup.items.map((item) => {
            const words = stepWords(item.id);
            return (
              <li key={item.id} data-done={item.done || undefined}>
                <span className="home-checklist__mark">
                  {item.done ? <FlowIcon name="check" /> : null}
                  <span className="ws-console-hidden">{item.done ? m.stepDoneLabel : item.available ? m.stepToDoLabel : m.stepSoonLabel}</span>
                </span>
                <span className="home-checklist__text">
                  <span className="home-checklist__title">{words.title}</span>
                  <span className="home-checklist__note">{words.detail}</span>
                </span>
                {stepAction(item)}
              </li>
            );
          })}
        </ol>
      </section>
      <span id={mailWhy} className="ws-console-hidden">
        {m.mailWhy}
      </span>
      <div className="ws-console-cards home-cards">
        <ConsoleCard
          title={m.users}
          icon="people-outline"
          action={
            <FlowLink href={`/u/${slot}/users`} variant="link">
              {m.viewAll}
            </FlowLink>
          }
        >
          <div className="home-faces">
            <span className="home-faces__row" aria-hidden="true">
              {people.faces.slice(0, 4).map((face) =>
                face.displayName ? (
                  <AccountFace key={face.memberId} name={face.displayName} email="" avatarUrl={face.photoUrl} size="small" toneKey={face.memberId} />
                ) : (
                  <span key={face.memberId} className="ws-flow-avatar ws-flow-avatar--outline ws-flow-avatar--small">
                    <FlowIcon name="person" />
                  </span>
                ),
              )}
            </span>
            <span className="home-card__soft">{m.people(people.total, people.invited)}</span>
          </div>
          <div className="home-links">
            <FlowLink href={`/u/${slot}/users/add`} variant="link">
              {m.addPerson}
            </FlowLink>
            <FlowLink href={`/u/${slot}/users`} variant="link">
              {m.resetPassword}
            </FlowLink>
          </div>
        </ConsoleCard>
        <ConsoleCard
          title={m.domain}
          icon="globe"
          action={
            <FlowLink href={domainsHref} variant="link">
              {m.manage}
            </FlowLink>
          }
        >
          {primary ? (
            <>
              <p className="home-domain" translate="no">
                {primary.domain}
              </p>
              <ConsoleFacts
                facts={[
                  { label: m.ownership, value: <StatusTag tone={verified ? 'success' : 'warning'}>{verified ? m.verified : m.notVerified}</StatusTag> },
                  // The server doesn't check mail or protection yet and nothing can switch them on, so both read as the board's not-yet state.
                  { label: m.mail, value: <StatusTag>{m.off}</StatusTag> },
                  { label: m.protection, value: <StatusTag>{m.notSetUp}</StatusTag> },
                ]}
              />
            </>
          ) : (
            <p className="ws-console-muted">{m.noDomain}</p>
          )}
        </ConsoleCard>
        <ConsoleCard
          title={m.billing}
          icon="card"
          action={
            <FlowLink href={`/u/${slot}/billing`} variant="link">
              {m.details}
            </FlowLink>
          }
        >
          <div className="home-card__fact">
            <span className="home-card__strong">{billing.title}</span>
            <span className="home-card__soft">{billing.body}</span>
          </div>
        </ConsoleCard>
        <ConsoleCard
          title={m.security}
          icon="shield-outline"
          action={
            <FlowLink href={`/u/${slot}/security`} variant="link">
              {m.review}
            </FlowLink>
          }
        >
          <div className="home-card__fact">
            <span className="home-card__strong">{m.twoStep(twoStep.enrolled, twoStep.total)}</span>
            <span className="home-card__soft">{m.securityBody}</span>
          </div>
        </ConsoleCard>
      </div>
    </>
  );
}
