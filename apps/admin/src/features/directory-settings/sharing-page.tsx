import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DirectorySharing } from '@yahel/api-client';
import { Choice, ChoiceGroup, ConsolePage, FlowButton, FlowNotice, FlowSwitch, SaveBar } from '@yahel/ui';
import { useId, useState } from 'react';
import { notify } from '../../toast';
import { LeaveDialog } from './dialogs';
import { failureOf, loadFailureOf } from './failures';
import { directorySettingsMessages } from './messages';
import type { DirectorySettingsPageProps } from './overview-page';
import { directorySettingsKey, overviewQuery } from './queries';
import { useLeaveGuard } from './use-leave-guard';
import './directory-settings.css';

const m = directorySettingsMessages;
const s = m.sharing;

/** How many of Sharing's four answers differ from what is saved. */
export const sharingChanges = (saved: DirectorySharing, draft: DirectorySharing | null) => (draft ? (['contactSharing', 'addresses', 'contactsDirectory', 'externalApps'] as const).filter((key) => saved[key] !== draft[key]).length : 0);

/** Only the answers that changed, so two admins saving at once don't undo each other's other answers. */
export const changedSharing = (saved: DirectorySharing, draft: DirectorySharing): Partial<DirectorySharing> =>
  Object.fromEntries((['contactSharing', 'addresses', 'contactsDirectory', 'externalApps'] as const).filter((key) => saved[key] !== draft[key]).map((key) => [key, draft[key]]));

/** Sharing: contact sharing, and while it is on which addresses show and what the Contacts directory lists; and what outside apps can see. One Save for all of it. */
export function SharingPage({ session, tenantId, organisation, crumbs, crumbsLabel, slot }: DirectorySettingsPageProps) {
  const overview = useQuery(overviewQuery(session, tenantId));
  return (
    <ConsolePage crumbs={crumbs} crumbsLabel={crumbsLabel} back={{ href: `/u/${slot}/directory-settings`, label: m.back }} title={s.title} lede={s.lede(organisation)}>
      {overview.data ? (
        <SharingForm key={JSON.stringify(overview.data.sharing)} session={session} tenantId={tenantId} organisation={organisation} saved={overview.data.sharing} />
      ) : overview.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void overview.refetch()}>{m.tryAgain}</FlowButton>}>
          {loadFailureOf(overview.error)}
        </FlowNotice>
      ) : (
        <div role="status" aria-label={m.loading} className="ws-skeleton ds-skeleton" />
      )}
    </ConsolePage>
  );
}

function SharingForm({ session, tenantId, organisation, saved }: Pick<DirectorySettingsPageProps, 'session' | 'tenantId' | 'organisation'> & { saved: DirectorySharing }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<DirectorySharing | null>(null);
  const shown = draft ?? saved;
  const changes = sharingChanges(saved, draft);
  const set = (patch: Partial<DirectorySharing>) => {
    const next = { ...shown, ...patch };
    setDraft(sharingChanges(saved, next) ? next : null);
  };
  const leave = useLeaveGuard(changes > 0, () => setDraft(null));
  const save = useMutation({
    mutationFn: (body: Partial<DirectorySharing>) => session.admin.tenants.directorySettings.updateSharing(body),
    onSuccess: async (sharing) => {
      notify(s.saved);
      queryClient.setQueryData(overviewQuery(session, tenantId).queryKey, (old) => (old ? { ...old, sharing } : old));
      await queryClient.invalidateQueries({ queryKey: directorySettingsKey(tenantId) });
    },
    onError: (error) => notify(failureOf(error), 'danger'),
  });
  const aboutId = useId();
  return (
    <div className="ds-stack">
      <section className="ds-card ds-card--padded" aria-labelledby={`${aboutId}t`}>
        <div className="ds-setting">
          <div className="ds-setting__text">
            <h2 id={`${aboutId}t`} className="ds-card__title">
              {s.contactSharing}
            </h2>
            <span id={aboutId} className="ds-card__about">
              {s.contactSharingAbout(organisation)}
            </span>
          </div>
          <span className="ds-setting__control">
            <span className="ds-setting__state" aria-hidden="true">
              {shown.contactSharing ? s.on : s.off}
            </span>
            <FlowSwitch label={s.contactSharingSwitch(organisation)} describedBy={aboutId} isSelected={shown.contactSharing} onChange={(contactSharing) => set({ contactSharing })} />
          </span>
        </div>
        {shown.contactSharing ? (
          <div className="ds-two">
            <div className="ds-radios">
              <span className="ds-label" aria-hidden="true">
                {s.addresses}
              </span>
              <ChoiceGroup label={s.addresses} value={shown.addresses} onChange={(addresses) => set({ addresses })}>
                {s.addressOptions.map((option) => (
                  <Choice key={option.value} value={option.value} detail={option.about}>
                    {option.label}
                  </Choice>
                ))}
              </ChoiceGroup>
            </div>
            <div className="ds-radios">
              <span className="ds-label" aria-hidden="true">
                {s.listing}
              </span>
              <ChoiceGroup label={s.listing} value={shown.contactsDirectory} onChange={(contactsDirectory) => set({ contactsDirectory })}>
                {s.listingOptions(organisation).map((option) => (
                  <Choice key={option.value} value={option.value} detail={option.about}>
                    {option.label}
                  </Choice>
                ))}
              </ChoiceGroup>
            </div>
          </div>
        ) : null}
      </section>
      <section className="ds-card ds-card--padded" aria-labelledby={`${aboutId}o`}>
        <div className="ds-setting__text">
          <h2 id={`${aboutId}o`} className="ds-card__title">
            {s.outside}
          </h2>
          <span className="ds-card__about">{s.outsideAbout}</span>
        </div>
        <div className="ds-cards ds-cards--two">
          <ChoiceGroup label={s.outsideLabel} value={shown.externalApps} onChange={(externalApps) => set({ externalApps })}>
            {s.outsideOptions(organisation).map((option) => (
              <Choice key={option.value} value={option.value} detail={option.about}>
                {option.label}
              </Choice>
            ))}
          </ChoiceGroup>
        </div>
      </section>
      {changes ? (
        <SaveBar label={m.save.label} status={m.save.count(changes)} isSaving={save.isPending} savingLabel={m.save.saving} discardLabel={m.save.discard} saveLabel={m.save.save} onDiscard={() => setDraft(null)} onSave={() => (save.isPending ? undefined : save.mutate(changedSharing(saved, shown)))} />
      ) : null}
      <LeaveDialog isOpen={leave.isAsking} text={m.leave.sharing} onKeep={leave.keep} onDiscard={leave.discard} />
    </div>
  );
}
