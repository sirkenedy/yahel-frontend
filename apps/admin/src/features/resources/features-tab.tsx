import { useMutation, useQuery } from '@tanstack/react-query';
import type { ResourceFeature, ResourceFeatureType } from '@yahel/api-client';
import { Choice, ChoiceGroup, ConsoleDialog, ConsoleMenu, ConsolePlaceholder, FlowButton, FlowNotice, FlowTextField } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { codeOf, failureOf } from './failures';
import { resourcesMessages } from './messages';
import { LIMITS } from './naming';
import { closeUnless, KindTile, TabBar } from './parts';
import { featuresQuery, useRefreshResources } from './queries';

const m = resourcesMessages.features;
const types: readonly ResourceFeatureType[] = ['video_conferencing', 'telephony', 'other'];

interface FeaturesTabProps {
  session: AdminSession;
  tenantId: string;
  onAdd: () => void;
  onEdit: (feature: ResourceFeature) => void;
}

/** The Features tab: the organisation's one list of what rooms have, each with how many resources use it. */
export function FeaturesTab({ session, tenantId, onAdd, onEdit }: FeaturesTabProps) {
  const features = useQuery(featuresQuery(session, tenantId));
  const [deleting, setDeleting] = useState<ResourceFeature | null>(null);
  return (
    <div className="res-tab">
      <TabBar intro={m.intro} primary={{ label: m.add, onPress: onAdd }} />
      {!features.data ? (
        features.isError ? (
          <FlowNotice tone="danger" actions={<FlowButton onPress={() => void features.refetch()}>{resourcesMessages.tryAgain}</FlowButton>}>
            {resourcesMessages.failedLoad}
          </FlowNotice>
        ) : (
          <div role="status" aria-label={resourcesMessages.loading} className="ws-skeleton console__placeholder" />
        )
      ) : !features.data.items.length ? (
        <ConsolePlaceholder icon="tag" align="center" title={m.noneYetTitle}>
          {m.noneYet}
        </ConsolePlaceholder>
      ) : (
        <div className="res-table">
          <div className="res-table__head res-frow" aria-hidden="true">
            <span>{m.columns.feature}</span>
            <span>{m.columns.type}</span>
            <span>{m.columns.usedBy}</span>
            <span />
          </div>
          <ul className="res-table__rows" aria-label={m.table}>
            {features.data.items.map((feature) => (
              <li key={feature._id} className="res-frow">
                <span className="res-frow__name">
                  <KindTile kind="feature" />
                  <span className="res-brow__titles">
                    <span className="res-brow__title">{feature.name}</span>
                    <span className="res-brow__phone">{`${resourcesMessages.featureType[feature.type]} · ${m.usedBy(feature.usedBy)}`}</span>
                  </span>
                </span>
                <span className="res-frow__cell">{resourcesMessages.featureType[feature.type]}</span>
                <span className="res-frow__cell">{m.usedBy(feature.usedBy)}</span>
                <span className="res-brow__actions">
                  <ConsoleMenu
                    look="row"
                    label={m.actions(feature.name)}
                    heading={feature.name}
                    items={[
                      { id: 'edit', label: m.menu.edit, icon: 'pencil' },
                      { id: 'delete', label: m.menu.delete, icon: 'trash' },
                    ]}
                    onAction={(id) => (id === 'edit' ? onEdit(feature) : setDeleting(feature))}
                  />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {deleting ? <DeleteFeatureDialog session={session} tenantId={tenantId} feature={deleting} onClose={() => setDeleting(null)} /> : null}
    </div>
  );
}

/** Adding a feature, or renaming one and changing its type. */
export function FeatureDialog({ session, tenantId, feature, onClose }: { session: AdminSession; tenantId: string; feature: ResourceFeature | null; onClose: () => void }) {
  const d = m.dialog;
  const refresh = useRefreshResources(tenantId);
  const [name, setName] = useState(feature?.name ?? '');
  const [type, setType] = useState<ResourceFeatureType>(feature?.type ?? 'other');
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => (feature ? session.admin.tenants.resourceFeatures.update(feature._id, { name: name.trim(), type }) : session.admin.tenants.resourceFeatures.create({ name: name.trim(), type })),
    onSuccess: async (saved) => {
      notify(feature ? d.saved : d.added(saved.name));
      onClose();
      await refresh();
    },
    onError: (failure) => {
      if (codeOf(failure) === 'RESOURCE_FEATURE_NAME_TAKEN' || codeOf(failure) === 'DUPLICATE_RECORD') setError(d.nameTaken(name.trim()));
    },
  });
  const submit = () => {
    if (save.isPending) return;
    if (!name.trim()) return setError(d.nameMissing);
    save.mutate();
  };
  return (
    <ConsoleDialog
      actionSize="console"
      isOpen
      role="dialog"
      size="md"
      onOpenChange={closeUnless(save.isPending, onClose)}
      icon="tag"
      title={feature ? d.editTitle : d.addTitle}
      lede={d.lede}
      closeLabel={resourcesMessages.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={save.isPending}>
            {resourcesMessages.cancel}
          </FlowButton>
          <FlowButton variant="primary" onPress={submit} isPending={save.isPending} pendingLabel={resourcesMessages.saving}>
            {feature ? resourcesMessages.save : d.addSubmit}
          </FlowButton>
        </>
      }
    >
      <form
        className="res-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <FlowTextField
          label={d.name}
          placeholder={d.namePlaceholder}
          value={name}
          onChange={(next) => {
            setName(next.slice(0, LIMITS.featureName));
            setError(null);
            save.reset();
          }}
          maxLength={LIMITS.featureName}
          error={error ?? undefined}
          autoComplete="off"
          isDisabled={save.isPending}
        />
        <ChoiceGroup label={d.type} value={type} onChange={setType} isDisabled={save.isPending}>
          {types.map((one) => (
            <Choice key={one} value={one} detail={resourcesMessages.featureTypeDetail[one]}>
              {resourcesMessages.featureType[one]}
            </Choice>
          ))}
        </ChoiceGroup>
        {save.isError && !error ? <FlowNotice tone="danger">{failureOf(save.error)}</FlowNotice> : null}
      </form>
    </ConsoleDialog>
  );
}

/** Deleting a feature, saying how many resources it comes off. */
function DeleteFeatureDialog({ session, tenantId, feature, onClose }: { session: AdminSession; tenantId: string; feature: ResourceFeature; onClose: () => void }) {
  const d = m.delete;
  const refresh = useRefreshResources(tenantId);
  const remove = useMutation({
    mutationFn: () => session.admin.tenants.resourceFeatures.remove(feature._id),
    onSuccess: async () => {
      notify(d.done(feature.name));
      onClose();
      await refresh();
    },
  });
  return (
    <ConsoleDialog
      actionSize="console"
      isOpen
      onOpenChange={closeUnless(remove.isPending, onClose)}
      icon="trash"
      tone="danger"
      title={d.title(feature.name)}
      lede={d.lede}
      closeLabel={resourcesMessages.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={remove.isPending}>
            {resourcesMessages.cancel}
          </FlowButton>
          <FlowButton variant="danger" onPress={() => remove.mutate()} isPending={remove.isPending} pendingLabel={resourcesMessages.saving}>
            {d.submit}
          </FlowButton>
        </>
      }
    >
      <p className="res-dialog-text">{feature.usedBy ? d.used(feature.usedBy) : d.unused}</p>
      {remove.isError ? <FlowNotice tone="danger">{failureOf(remove.error)}</FlowNotice> : null}
    </ConsoleDialog>
  );
}
