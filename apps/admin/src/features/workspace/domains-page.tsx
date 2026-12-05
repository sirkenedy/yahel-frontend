import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { WorkspaceDomain } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { ConsoleCard, ConsoleDialog, ConsoleFacts, ConsolePage, FlowButton, FlowLink, FlowNotice, StatusTag } from '@yahel/ui';
import type { ConsoleCrumb } from '@yahel/ui';
import { useState } from 'react';
import { notify } from '../../toast';
import { needsRecord } from './domain-record';
import { failureOf } from './feedback';
import { domainMessages as m } from './messages';
import { domainsQuery } from './queries';

export interface DomainsPageProps {
  session: AdminSession;
  tenantId: string;
  slot: string;
  crumbs?: ConsoleCrumb[];
  crumbsLabel?: string;
}

/** The organisation's domains: the primary one and how it is set up, and any others. Verifying happens in Domain setup; adding more comes later. */
export function DomainsPage({ session, tenantId, slot, crumbs, crumbsLabel }: DomainsPageProps) {
  const domains = useQuery(domainsQuery(session, tenantId));
  const primary = domains.data?.find((domain) => domain.isPrimary) ?? null;
  const others = domains.data?.filter((domain) => domain !== primary) ?? [];

  return (
    <ConsolePage crumbs={crumbs} crumbsLabel={crumbsLabel} title={m.title} lede={m.lede}>
      {domains.isPending ? (
        <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />
      ) : domains.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void domains.refetch()}>{m.tryAgain}</FlowButton>}>
          {m.failed}
        </FlowNotice>
      ) : (
        <>
          {domains.data.length === 0 ? <FlowNotice>{m.empty}</FlowNotice> : null}
          {primary ? <DomainCard session={session} tenantId={tenantId} slot={slot} domain={primary} /> : null}
          {others.length ? (
            <section className="ws-console-page" aria-labelledby="domains-others">
              <h2 id="domains-others" className="ws-console-section-title">
                {m.others}
              </h2>
              {others.map((domain) => (
                <DomainCard key={domain._id} session={session} tenantId={tenantId} slot={slot} domain={domain} level={3} />
              ))}
            </section>
          ) : null}
          <FlowNotice>{m.later}</FlowNotice>
        </>
      )}
    </ConsolePage>
  );
}

interface DomainCardProps {
  session: AdminSession;
  tenantId: string;
  slot: string;
  domain: WorkspaceDomain;
  level?: 2 | 3;
}

function DomainCard({ session, tenantId, slot, domain, level = 2 }: DomainCardProps) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: domainsQuery(session, tenantId).queryKey });
  const primary = useMutation({
    mutationFn: () => session.admin.tenants.domains.setPrimary(domain._id),
    onSuccess: () => notify(m.madePrimary(domain.domain)),
    onError: (error) => notify(failureOf(error, 'primary', domain.domain), 'danger'),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: () => session.admin.tenants.domains.remove(domain._id),
    onSuccess: () => notify(m.removed(domain.domain)),
    onError: (error) => notify(failureOf(error, 'remove', domain.domain), 'danger'),
    onSettled: () => {
      setConfirming(false);
      return refresh();
    },
  });
  const verified = domain.status === 'verified';
  const busy = primary.isPending || remove.isPending;

  return (
    <div className="domains-card">
    <ConsoleCard title={domain.domain} level={level} action={domain.isPrimary ? <StatusTag tone="info">{m.primary}</StatusTag> : null}>
      <ConsoleFacts
        facts={[
          { label: m.ownership, value: <StatusTag tone={verified ? 'success' : 'warning'}>{m.status[domain.status] ?? domain.status}</StatusTag> },
          { label: m.mail, value: <StatusTag tone={domain.mxConfigured ? 'success' : 'neutral'}>{domain.mxConfigured ? m.on : m.off}</StatusTag> },
          { label: m.protection, value: <StatusTag>{m.notSetUp}</StatusTag> },
          { label: m.host, value: m.notYet, empty: true },
        ]}
      />
      <div className="user-actions">
        {needsRecord(domain) ? (
          <FlowLink href={`/u/${slot}/setup?step=record&domain=${encodeURIComponent(domain._id)}`} variant="primary" aria-label={m.verifyLabel(domain.domain)}>
            {m.verify}
          </FlowLink>
        ) : null}
        {verified && !domain.isPrimary ? (
          <FlowButton onPress={() => primary.mutate()} isPending={primary.isPending} pendingLabel={m.makingPrimary} isDisabled={busy}>
            {m.makePrimary}
          </FlowButton>
        ) : null}
        {domain.isPrimary ? null : (
          <FlowButton variant="destructive" aria-label={m.removeLabel(domain.domain)} onPress={() => setConfirming(true)} isDisabled={busy}>
            {m.remove}
          </FlowButton>
        )}
      </div>
      <ConsoleDialog
        isOpen={confirming}
        onOpenChange={(open) => (open || remove.isPending ? undefined : setConfirming(false))}
        title={m.removeTitle(domain.domain)}
        icon="trash"
        tone="danger"
        actions={
          <>
            <FlowButton variant="quiet" onPress={() => setConfirming(false)} isDisabled={remove.isPending}>
              {m.cancel}
            </FlowButton>
            <FlowButton variant="danger" onPress={() => remove.mutate()} isPending={remove.isPending} pendingLabel={m.removing}>
              {m.remove}
            </FlowButton>
          </>
        }
      >
        <p>{m.removeBody}</p>
      </ConsoleDialog>
    </ConsoleCard>
    </div>
  );
}
