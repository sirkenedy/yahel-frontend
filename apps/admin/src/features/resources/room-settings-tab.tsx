import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BookingHorizon, BookingMaxDuration, NewResourceAccess, RoomSettings, UpdateRoomSettingsBody } from '@yahel/api-client';
import { Choice, ChoiceGroup, ConsoleCard, FlowButton, FlowCheckbox, FlowChip, FlowChips, FlowIcon, FlowNotice, FlowSwitch, SearchField, ToggleChip } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { failureOf } from './failures';
import { resourcesMessages } from './messages';
import { roomChoicesQuery, roomSettingsQuery } from './queries';
import { useDebouncedValue } from './use-debounced-value';

const m = resourcesMessages.settings;
const minutes = [5, 10, 15] as const;
const durations: readonly BookingMaxDuration[] = ['30m', '1h', '4h', 'all_day'];
const horizons: readonly BookingHorizon[] = ['1m', '3m', '6m', '1y'];
const accesses: readonly NewResourceAccess[] = ['everyone', 'no_one'];

/** Only the parts of the settings that changed, each sent whole. */
export function settingsChanges(before: RoomSettings, after: RoomSettings): UpdateRoomSettingsBody {
  const body: UpdateRoomSettingsBody = {};
  if (JSON.stringify(before.release) !== JSON.stringify(after.release)) body.release = after.release;
  if (JSON.stringify(before.limits) !== JSON.stringify(after.limits)) body.limits = after.limits;
  if (before.newResourceAccess !== after.newResourceAccess) body.newResourceAccess = after.newResourceAccess;
  return body;
}

/** Room settings: room release, booking limits and who can book new resources, for every room that doesn't set its own. */
export function RoomSettingsTab({ session, tenantId, organisation }: { session: AdminSession; tenantId: string; organisation: string }) {
  const settings = useQuery(roomSettingsQuery(session, tenantId));
  if (!settings.data) {
    return settings.isError ? (
      <FlowNotice tone="danger" actions={<FlowButton onPress={() => void settings.refetch()}>{resourcesMessages.tryAgain}</FlowButton>}>
        {resourcesMessages.failedLoad}
      </FlowNotice>
    ) : (
      <div role="status" aria-label={resourcesMessages.loading} className="ws-skeleton console__placeholder" />
    );
  }
  return <SettingsForm key={JSON.stringify(settings.data)} session={session} tenantId={tenantId} organisation={organisation} saved={settings.data} />;
}

function SettingsForm({ session, tenantId, organisation, saved }: { session: AdminSession; tenantId: string; organisation: string; saved: RoomSettings }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<RoomSettings>(saved);
  const [choosing, setChoosing] = useState(false);
  const [q, setQ] = useState('');
  const search = useDebouncedValue(q.trim(), 300);
  const rooms = useQuery({ ...roomChoicesQuery(session, tenantId, search), placeholderData: keepPreviousData });
  const known = useQuery(roomChoicesQuery(session, tenantId, ''));
  const save = useMutation({
    mutationFn: (body: UpdateRoomSettingsBody) => session.admin.tenants.roomSettings.update(body),
    onSuccess: (next) => {
      notify(m.saved);
      queryClient.setQueryData(roomSettingsQuery(session, tenantId).queryKey, next);
    },
  });
  const release = draft.release;
  const setRelease = (patch: Partial<RoomSettings['release']>) => setDraft((now) => ({ ...now, release: { ...now.release, ...patch } }));
  const nameOf = (id: string) => [...(known.data?.items ?? []), ...(rooms.data?.items ?? [])].find((one) => one._id === id);
  const changes = settingsChanges(saved, draft);
  return (
    <div className="res-tab">
      <p className="res-tabbar__intro">{m.intro}</p>
      <ConsoleCard title={m.release}>
        <p className="res-quiet">{m.releaseAbout}</p>
        <div className="res-setting">
          <span className="res-setting__text">
            <span className="res-setting__title">{m.releaseSwitch}</span>
            <span className="res-quiet">{release.enabled ? m.releaseOn(release.noCheckInAfterMinutes) : m.releaseOff}</span>
          </span>
          <FlowSwitch label={m.releaseSwitch} isSelected={release.enabled} onChange={(enabled) => setRelease({ enabled })} />
        </div>
        {release.enabled ? (
          <div className="res-form">
            <span className="res-field-label">{m.when}</span>
            <FlowCheckbox isSelected isDisabled onChange={() => undefined}>
              <span className="res-check-text">
                <span>{m.noCheckIn}</span>
                <span className="res-quiet">{m.noCheckInDetail}</span>
              </span>
            </FlowCheckbox>
            <div className="res-wait">
              <span className="res-quiet">{m.wait}</span>
              <FlowChips label={m.waitLabel} isLabelHidden value={String(release.noCheckInAfterMinutes)} onChange={(value) => setRelease({ noCheckInAfterMinutes: Number(value) as RoomSettings['release']['noCheckInAfterMinutes'] })} layout="compact">
                {minutes.map((one) => (
                  <FlowChip key={one} value={String(one)}>
                    {m.minutes(one)}
                  </FlowChip>
                ))}
              </FlowChips>
              <span className="res-quiet">{m.afterStart}</span>
            </div>
            <FlowCheckbox isSelected={release.releaseDeclinedRecurring} onChange={(releaseDeclinedRecurring) => setRelease({ releaseDeclinedRecurring })}>
              <span className="res-check-text">
                <span>{m.declined}</span>
                <span className="res-quiet">{m.declinedDetail}</span>
              </span>
            </FlowCheckbox>
            <FlowCheckbox isSelected={release.emailOrganiser} onChange={(emailOrganiser) => setRelease({ emailOrganiser })}>
              <span className="res-check-text">
                <span>{m.email}</span>
                <span className="res-quiet">{m.emailDetail}</span>
              </span>
            </FlowCheckbox>
            <span className="res-field-label">{m.never}</span>
            <div className="res-tags">
              {release.neverRelease.length ? null : <span className="res-quiet">{m.neverNone}</span>}
              {release.neverRelease.map((id) => {
                const name = nameOf(id)?.name ?? id;
                return (
                  <span key={id} className="res-chip">
                    <span>{name}</span>
                    <button type="button" aria-label={m.neverRemove(name)} onClick={() => setRelease({ neverRelease: release.neverRelease.filter((one) => one !== id) })}>
                      <FlowIcon name="close" />
                    </button>
                  </span>
                );
              })}
              <FlowButton variant="quiet" size="small" icon={choosing ? 'chevron-down' : 'plus'} onPress={() => setChoosing(!choosing)} aria-expanded={choosing}>
                {m.chooseRooms}
              </FlowButton>
            </div>
            {choosing ? (
              <div className="res-form">
                <SearchField label={m.roomSearch} placeholder={m.roomSearch} value={q} onChange={setQ} />
                <div className="res-toggles" role="group" aria-label={m.roomsList}>
                  {(rooms.data?.items ?? []).map((room) => (
                    <ToggleChip
                      key={room._id}
                      detail={[room.location.building.name, room.location.floor.name].join(' · ')}
                      isSelected={release.neverRelease.includes(room._id)}
                      onChange={(on) => setRelease({ neverRelease: on ? [...release.neverRelease, room._id] : release.neverRelease.filter((one) => one !== room._id) })}
                    >
                      {room.name}
                    </ToggleChip>
                  ))}
                </div>
                {rooms.data && rooms.data.meta.totalPages > 1 ? <p className="res-quiet">{m.roomsMore}</p> : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </ConsoleCard>
      <ConsoleCard title={m.limits}>
        <p className="res-quiet">{m.limitsAbout}</p>
        <FlowChips label={m.longest} value={draft.limits.maxDuration} onChange={(maxDuration) => setDraft((now) => ({ ...now, limits: { ...now.limits, maxDuration } }))} layout="compact">
          {durations.map((one) => (
            <FlowChip key={one} value={one}>
              {resourcesMessages.maxDuration[one]}
            </FlowChip>
          ))}
        </FlowChips>
        <FlowChips label={m.ahead} value={draft.limits.horizon} onChange={(horizon) => setDraft((now) => ({ ...now, limits: { ...now.limits, horizon } }))} layout="compact">
          {horizons.map((one) => (
            <FlowChip key={one} value={one}>
              {resourcesMessages.horizon[one]}
            </FlowChip>
          ))}
        </FlowChips>
        <span className="res-field-label">{m.newResources}</span>
        <ChoiceGroup label={m.newResources} value={draft.newResourceAccess} onChange={(newResourceAccess) => setDraft((now) => ({ ...now, newResourceAccess }))}>
          {accesses.map((one) => {
            const words = m.newAccess[one](organisation);
            return (
              <Choice key={one} value={one} detail={words.detail}>
                {words.label}
              </Choice>
            );
          })}
        </ChoiceGroup>
      </ConsoleCard>
      {save.isError ? <FlowNotice tone="danger">{failureOf(save.error)}</FlowNotice> : null}
      <div className="res-foot">
        <span className="res-quiet">{m.later}</span>
        <FlowButton
          variant="primary"
          isPending={save.isPending}
          pendingLabel={resourcesMessages.saving}
          onPress={() => {
            if (!Object.keys(changes).length) return notify(m.unchanged, 'info');
            save.mutate(changes);
          }}
        >
          {m.save}
        </FlowButton>
      </div>
    </div>
  );
}
