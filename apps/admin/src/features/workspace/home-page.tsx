import { useQuery } from '@tanstack/react-query';
import type { Session } from '@yahel/auth';
import { AccountFace, ConsoleBanner, ConsoleCard, ConsoleFacts, ConsolePage, FlowButton, FlowIcon, FlowLink, FlowNotice, StatusTag } from '@yahel/ui';
import { useId } from 'react';
import { useStore } from 'zustand';
import { needsRecord } from './domain-record';
import { homeMessages as m } from './messages';
import { domainsQuery, peopleCountQuery, workspaceQuery } from './queries';

export interface HomePageProps {
  session: Session;
  tenantId: string;
  /** The workspace's name from the session's context, shown until the workspace itself answers. */
  name: string;
  slot: string;
}

/** Admin's home: the next step, the setup checklist, and a card each for users, the domain, billing and security. */
export function HomePage({ session, tenantId, name, slot }: HomePageProps) {
  const me = useStore(session.store, (state) => state.profile);
  const workspace = useQuery(workspaceQuery(session, tenantId));
  const domains = useQuery(domainsQuery(session, tenantId));
  const people = useQuery(peopleCountQuery(session, tenantId));
  const organisation = workspace.data?.displayName || name;
  const primary = domains.data?.find((domain) => domain.isPrimary) ?? domains.data?.[0] ?? null;
  const shown = primary?.domain ?? m.yourDomain;
  const verified = primary?.status === 'verified';
  const unverified = domains.data?.find(needsRecord);
  const setupHref = `/u/${slot}/setup`;
  const firstName = me?.firstName?.trim();
  const mailWhy = useId();
  const mailNext = verified && !primary?.mxConfigured;

  const steps: { key: string; title: string; detail: string; done: boolean; minutes: number; action?: { href: string; label: string } }[] = [
    { key: 'account', title: m.steps.account.title, detail: m.steps.account.detail, done: true, minutes: 0 },
    { key: 'verify', title: m.steps.verify.title, detail: m.steps.verify.detail(shown), done: verified, minutes: 5, action: verified ? undefined : primary ? { href: setupHref, label: m.verify } : { href: `/u/${slot}/domains`, label: m.addDomainAction } },
    { key: 'mail', title: m.steps.mail.title, detail: m.steps.mail.detail(shown), done: !!primary?.mxConfigured, minutes: 5 },
    { key: 'team', title: m.steps.team.title, detail: m.steps.team.detail(people.data?.meta.total ?? 1), done: (people.data?.meta.total ?? 0) > 1, minutes: 5 },
    { key: 'protect', title: m.steps.protect.title, detail: m.steps.protect.detail, done: false, minutes: 10 },
  ];
  const done = steps.filter((step) => step.done).length;
  const left = steps.filter((step) => !step.done);
  const others = people.data?.items.filter((one) => one.globalIdentityId !== me?.id).slice(0, 3) ?? [];
  const meFace = me ? <AccountFace name={me.displayName || me.email} email={me.email} initials={[me.firstName, me.lastName].map((part) => part?.trim()[0]).filter(Boolean).join('').toUpperCase() || undefined} size="small" /> : null;

  return (
    <ConsolePage
      leading={
        <span className="home-mark" aria-hidden="true">
          {organisation.trim()[0]?.toUpperCase()}
        </span>
      }
      title={firstName ? m.welcome(firstName) : m.welcomeBack}
      lede={m.subtitle(organisation, primary?.domain ?? null)}
    >
      {domains.isPending ? (
        <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />
      ) : domains.isError ? (
        <FlowNotice
          tone="danger"
          actions={
            <FlowButton
              onPress={() => {
                void domains.refetch();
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
        <>
          {unverified ? (
            <ConsoleBanner
              size="large"
              icon="sparkle"
              title={m.verifyTitle(unverified.domain)}
              action={
                <FlowLink href={unverified === primary ? setupHref : `${setupHref}?domain=${encodeURIComponent(unverified._id)}`} variant="primary">
                  {m.verifyAction}
                </FlowLink>
              }
            >
              {m.verifyText(unverified.domain)}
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
                <FlowLink href={`/u/${slot}/domains`} variant="primary">
                  {m.addDomainAction}
                </FlowLink>
              }
            >
              {m.addDomainText}
            </ConsoleBanner>
          ) : null}
          <section className="ws-console-card home-card" aria-labelledby="home-checklist">
            <div className="ws-console-card__head home-checklist__head">
              <span className="home-progress" role="img" aria-label={m.progressLabel(done, steps.length)}>
                <svg viewBox="0 0 52 52" aria-hidden="true">
                  <circle className="home-progress__track" cx="26" cy="26" r="22" />
                  <circle className="home-progress__arc" cx="26" cy="26" r="22" pathLength={100} strokeDasharray={`${(done / steps.length) * 100} 100`} />
                </svg>
                <span aria-hidden="true">{m.progressShort(done, steps.length)}</span>
              </span>
              <span className="home-checklist__titles">
                <h2 id="home-checklist" className="home-checklist__title-main">
                  {done === steps.length ? m.checklistDone : m.checklistTitle(organisation)}
                </h2>
                <span className="home-checklist__left">{left.length ? m.checklistLeft(left.length, left.reduce((sum, step) => sum + step.minutes, 0)) : m.checklistAllDone}</span>
              </span>
            </div>
            <ol className="home-checklist" aria-label={m.checklistLabel}>
              {steps.map((step) => (
                <li key={step.key} data-done={step.done || undefined}>
                  <span className="home-checklist__mark">
                    {step.done ? <FlowIcon name="check" /> : null}
                    <span className="ws-console-hidden">{step.done ? m.stepDoneLabel : m.stepToDoLabel}</span>
                  </span>
                  <span className="home-checklist__text">
                    <span className="home-checklist__title">{step.title}</span>
                    <span className="home-checklist__note">{step.detail}</span>
                  </span>
                  {step.action ? (
                    <FlowLink href={step.action.href} variant="quiet" size="small">
                      {step.action.label}
                    </FlowLink>
                  ) : step.key === 'mail' && mailNext ? (
                    <FlowButton variant="quiet" size="small" isDisabled aria-describedby={mailWhy}>
                      {m.mailStep}
                    </FlowButton>
                  ) : null}
                </li>
              ))}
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
                  {meFace}
                  {others.map((one) => (
                    <span key={one._id} className="ws-flow-avatar ws-flow-avatar--outline ws-flow-avatar--small">
                      <FlowIcon name="person" />
                    </span>
                  ))}
                </span>
                <span className="home-card__soft">{people.data ? m.people(people.data.meta.total, people.data.items.filter((one) => one.status === 'invited').length) : people.isError ? m.peopleUnknown : null}</span>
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
                <FlowLink href={`/u/${slot}/domains`} variant="link">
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
                      { label: m.mail, value: <StatusTag tone={primary.mxConfigured ? 'success' : 'neutral'}>{primary.mxConfigured ? m.on : m.off}</StatusTag> },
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
                <span className="home-card__strong">{m.billingPlan}</span>
                <span className="home-card__unknown">{m.billingUnknown}</span>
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
                <span className="home-card__strong">{m.securityTitle}</span>
                <span className="home-card__unknown">{m.securityUnknown}</span>
                <span className="home-card__soft">{m.securityBody}</span>
              </div>
            </ConsoleCard>
          </div>
        </>
      )}
    </ConsolePage>
  );
}
