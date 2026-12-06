import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import type { TargetAudience } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { ConsoleBanner, ConsoleMenu, ConsolePage, ConsolePlaceholder, FlowButton, FlowIcon, FlowLink, FlowNotice, StatusTag } from '@yahel/ui';
import type { ConsoleCrumb } from '@yahel/ui';
import { useState } from 'react';
import { appsOf, inListOrder } from './audience';
import { DeleteAudienceDialog, EditAudienceDialog } from './audience-dialogs';
import { AudienceMark } from './audience-fields';
import { audiencesMessages as m } from './messages';
import { audiencesQuery } from './queries';
import './audiences.css';

export interface AudiencesPageProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
  /** The audience just created, tagged New. */
  created?: string;
}

type Open = { kind: 'edit' | 'delete'; audience: TargetAudience } | null;

/** Directory › Target audiences: the audiences people are offered when they share. */
export function AudiencesPage({ session, tenantId, organisation, slot, crumbs, crumbsLabel, created }: AudiencesPageProps) {
  const list = useQuery(audiencesQuery(session, tenantId));
  const navigate = useNavigate();
  const [tip, setTip] = useState(true);
  const [open, setOpen] = useState<Open>(null);
  const audiences = inListOrder(list.data ?? []);
  const toAudience = (audienceId: string, hash?: string) => void navigate({ to: '/u/$slot/audiences/$audienceId', params: { slot, audienceId }, hash });
  const close = () => setOpen(null);

  return (
    <ConsolePage
      wide
      crumbs={crumbs}
      crumbsLabel={crumbsLabel}
      title={m.title}
      lede={list.data ? m.count(audiences.length) : undefined}
      actions={
        <FlowLink variant="primary" icon="plus" href={`/u/${slot}/audiences/create`}>
          {m.create}
        </FlowLink>
      }
    >
      {tip ? (
        <ConsoleBanner
          tone="info"
          icon="target"
          title={m.tip.title}
          action={
            <FlowButton variant="round" aria-label={m.tip.dismiss} onPress={() => setTip(false)}>
              <FlowIcon name="close" />
            </FlowButton>
          }
        >
          {m.tip.body}
        </ConsoleBanner>
      ) : null}
      {!list.data && list.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.refetch()}>{m.tryAgain}</FlowButton>}>
          {m.failed}
        </FlowNotice>
      ) : !list.data ? (
        <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />
      ) : audiences.length ? (
        <div className="aud-list" role="table" aria-label={m.table}>
          <div role="rowgroup" className="aud-list__head">
            <div role="row" className="aud-row">
              <span role="columnheader">{m.columns.name}</span>
              <span role="columnheader" data-col="members">
                {m.columns.members}
              </span>
              <span role="columnheader" data-col="description">
                {m.columns.description}
              </span>
              <span role="columnheader" data-col="used">
                {m.columns.usedIn}
              </span>
              <span role="columnheader" data-col="actions">
                <span className="ws-console-hidden">{m.columns.actions}</span>
              </span>
            </div>
          </div>
          <div role="rowgroup">
            {audiences.map((audience) => {
              const apps = appsOf(audience);
              const count = audience.memberCount;
              const used = m.usedIn(apps);
              return (
                <div key={audience._id} role="row" className="aud-row" data-new={audience._id === created || undefined}>
                  <span role="cell" className="aud-row__name">
                    <AudienceMark />
                    <span className="aud-row__text">
                      <span className="aud-row__title">
                        {audience.isDefault ? (
                          <span className="aud-row__label">{audience.name}</span>
                        ) : (
                          <Link className="aud-row__label aud-row__link" to="/u/$slot/audiences/$audienceId" params={{ slot, audienceId: audience._id }}>
                            {audience.name}
                          </Link>
                        )}
                        {audience.isDefault ? <StatusTag icon="lock">{m.isDefault}</StatusTag> : null}
                        {audience._id === created ? <StatusTag tone="info">{m.isNew}</StatusTag> : null}
                      </span>
                      <span className="aud-row__meta">{m.rowMeta(m.members(count), used)}</span>
                    </span>
                  </span>
                  <span role="cell" data-col="members">
                    {count}
                  </span>
                  <span role="cell" data-col="description" data-empty={!audience.description || undefined}>
                    {audience.description || m.noDescription}
                  </span>
                  <span role="cell" data-col="used">
                    {apps.length ? <StatusTag tone="success">{used}</StatusTag> : <span className="aud-row__unused">{used}</span>}
                  </span>
                  <span role="cell" data-col="actions">
                    {audience.isDefault ? (
                      <span className="aud-row__managed">{m.managed}</span>
                    ) : (
                      <ConsoleMenu
                        look="row"
                        label={m.actions(audience.name)}
                        items={[
                          { id: 'open', label: m.open, icon: 'forward' },
                          { id: 'edit', label: m.editDetails, icon: 'pencil' },
                          { id: 'delete', label: m.delete, icon: 'trash' },
                        ]}
                        onAction={(id) => (id === 'open' ? toAudience(audience._id) : setOpen({ kind: id === 'edit' ? 'edit' : 'delete', audience }))}
                      />
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <ConsolePlaceholder icon="target" title={m.none} align="center">
          {m.noneBody}
        </ConsolePlaceholder>
      )}
      {open?.kind === 'edit' ? <EditAudienceDialog session={session} tenantId={tenantId} organisation={organisation} audience={open.audience} onClose={close} /> : null}
      {open?.kind === 'delete' ? (
        <DeleteAudienceDialog
          session={session}
          tenantId={tenantId}
          organisation={organisation}
          audience={open.audience}
          usedIn={appsOf(open.audience)}
          onClose={close}
          onDeleted={close}
          onShowApps={() => toAudience(open.audience._id, 'apps')}
        />
      ) : null}
    </ConsolePage>
  );
}
