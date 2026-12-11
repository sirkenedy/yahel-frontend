import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BookingHorizon, BookingMaxDuration, NewResourceAccess, Resource, RoomSettings, UpdateRoomSettingsBody } from '@yahel/api-client';
import { Choice, ChoiceGroup, ConsoleCard, FlowButton, FlowCheckbox, FlowChip, FlowChips, FlowIcon, FlowNotice, FlowSwitch, MultiPicker, ToggleChip } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { failureOf } from './failures';
import { resourcesMessages } from './messages';
import { allRoomsQuery, roomSettingsQuery } from './queries';

const m = resourcesMessages.settings;
const minutes = [5, 10, 15] as const;
const durations: readonly BookingMaxDuration[] = ['30m', '1h', '4h', 'all_day'];
const horizons: readonly BookingHorizon[] = ['1m', '3m', '6m', '1y'];
const accesses: readonly NewResourceAccess[] = ['everyone', 'no_one'];

type Release = RoomSettings['release'];

/** Room release as it is sent: every field, the rooms that never release as ids. */
const releaseBody = (release: Release): NonNullable<UpdateRoomSettingsBody['release']> => ({
  enabled: release.enabled,
  noCheckInAfterMinutes: release.noCheckInAfterMinutes,
  noCheckIn: release.noCheckIn,
  releaseDeclinedRecurring: release.releaseDeclinedRecurring,
  emailOrganiser: release.emailOrganiser,
  neverRelease: release.neverRelease.map((room) => room._id),
});

/** Only the parts of the settings that changed, each sent whole, as the server replaces each part it is sent. */
export function settingsChanges(before: RoomSettings, after: RoomSettings): UpdateRoomSettingsBody {
  const body: UpdateRoomSettingsBody = {};
  if (JSON.stringify(releaseBody(before.release)) !== JSON.stringify(releaseBody(after.release))) body.release = releaseBody(after.release);
  if (before.limits.maxDuration !== after.limits.maxDuration || before.limits.horizon !== after.limits.horizon) body.limits = { maxDuration: after.limits.maxDuration, horizon: after.limits.horizon };
  if (before.newResourceAccess !== after.newResourceAccess) body.newResourceAccess = after.newResourceAccess;
  return body;
}

/** A room as the never-release list keeps it: its name and building, as the server answers. */
const neverReleaseOf = (room: Resource): Release['neverRelease'][number] => ({
  _id: room._id,
  name: room.name,
  building: room.location.building?.name ? { _id: room.location.building._id, name: room.location.building.name } : null,
});

/** Above this many rooms, the rooms that never release are chosen in the picker, grouped by building. */
const ROOM_CHIPS_UP_TO = 8;
const pm = resourcesMessages.longList;

/** The rooms that never release, for an organisation with many rooms: the chosen ones as chips, and the picker grouped by building. */
function NeverReleasePicker({ rooms, never, onChange }: { rooms: Resource[]; never: Release['neverRelease']; onChange: (never: Release['neverRelease']) => void }) {
  const groups = new Map<string, { id: string; label: string }>();
  for (const room of rooms) {
    const building = room.location.building;
    if (building && !groups.has(building._id)) groups.set(building._id, { id: building._id, label: m.roomsGroup(building.name ?? '', building.location?.city ?? null) });
  }
  const selected = never.map((one) => one._id);
  return (
    <MultiPicker
      items={rooms.map((room) => ({ id: room._id, label: room.name, chipLabel: room.location.building?.name ? m.neverIn(room.name, room.location.building.name) : room.name, detail: m.roomDetail(room.location.floor?.name ?? null, room.capacity), group: room.location.building?._id ?? '' }))}
      groups={[...groups.values()].sort((a, b) => a.label.localeCompare(b.label))}
      selected={selected}
      onChange={(ids) => onChange(ids.map((id) => never.find((one) => one._id === id) ?? neverReleaseOf(rooms.find((room) => room._id === id)!)))}
      title={m.roomsPicker}
      heading={m.never}
      countLabel={pm.chosen(selected.length)}
      buttonLabel={m.chooseRooms}
      searchLabel={m.roomsSearch}
      clearSearchLabel={pm.clearSearch}
      searchPlaceholder={m.roomsSearch}
      groupDetail={m.roomsGroupDetail}
      noMatch={pm.noMatch}
      removeLabel={m.neverRemove}
      emptyLabel={m.neverNone}
      moreLabel={pm.more}
      chipsLabel={m.never}
      clearLabel={pm.clear}
      doneLabel={pm.done}
      closeLabel={resourcesMessages.close}
      layout="inline"
    />
  );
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
  const rooms = useQuery(allRoomsQuery(session, tenantId));
  const save = useMutation({
    mutationFn: (body: UpdateRoomSettingsBody) => session.admin.tenants.roomSettings.update(body),
    onSuccess: (next) => {
      notify(m.saved);
      queryClient.setQueryData(roomSettingsQuery(session, tenantId).queryKey, next);
    },
  });
  const release = draft.release;
  const setRelease = (patch: Partial<Release>) => setDraft((now) => ({ ...now, release: { ...now.release, ...patch } }));
  const never = release.neverRelease;
  const changes = settingsChanges(saved, draft);
  return (
    <div className="res-tab res-settings">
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
            <FlowCheckbox isSelected={release.noCheckIn} onChange={(noCheckIn) => setRelease({ noCheckIn })}>
              <span className="res-check-text">
                <span>{m.noCheckIn}</span>
                <span className="res-quiet">{m.noCheckInDetail}</span>
              </span>
            </FlowCheckbox>
            <div className="res-wait">
              <span className="res-quiet">{m.wait}</span>
              <FlowChips label={m.waitLabel} isLabelHidden value={String(release.noCheckInAfterMinutes)} onChange={(value) => setRelease({ noCheckInAfterMinutes: Number(value) as Release['noCheckInAfterMinutes'] })} layout="segmented">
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
            {!rooms.data ? (
              rooms.isError ? (
                <FlowNotice tone="danger" actions={<FlowButton onPress={() => void rooms.refetch()}>{resourcesMessages.tryAgain}</FlowButton>}>
                  {resourcesMessages.failedLoad}
                </FlowNotice>
              ) : (
                <div role="status" aria-label={resourcesMessages.loading} className="ws-skeleton res-skeleton" />
              )
            ) : rooms.data.length > ROOM_CHIPS_UP_TO ? (
              <NeverReleasePicker rooms={rooms.data} never={never} onChange={(neverRelease) => setRelease({ neverRelease })} />
            ) : (
              <>
                <div className="res-tags">
                  {never.length ? null : <span className="res-quiet">{m.neverNone}</span>}
                  {never.map((room) => (
                    <span key={room._id} className="res-chip">
                      <span>{room.building ? m.neverIn(room.name, room.building.name) : room.name}</span>
                      <button type="button" aria-label={m.neverRemove(room.name)} onClick={() => setRelease({ neverRelease: never.filter((one) => one._id !== room._id) })}>
                        <FlowIcon name="close" />
                      </button>
                    </span>
                  ))}
                  <FlowButton variant="quiet" size="small" icon={choosing ? 'chevron-down' : 'plus'} onPress={() => setChoosing(!choosing)} aria-expanded={choosing}>
                    {m.chooseRooms}
                  </FlowButton>
                </div>
                {choosing ? (
                  <div className="res-toggles" role="group" aria-label={m.roomsList}>
                    {(rooms.data ?? []).map((room) => (
                      <ToggleChip
                        key={room._id}
                        detail={[room.location.building?.name, room.location.floor?.name].filter(Boolean).join(' · ')}
                        isSelected={never.some((one) => one._id === room._id)}
                        onChange={(on) => setRelease({ neverRelease: on ? [...never, neverReleaseOf(room)] : never.filter((one) => one._id !== room._id) })}
                      >
                        {room.name}
                      </ToggleChip>
                    ))}
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </ConsoleCard>
      <ConsoleCard title={m.limits}>
        <p className="res-quiet">{m.limitsAbout}</p>
        <FlowChips label={m.longest} value={draft.limits.maxDuration} onChange={(maxDuration) => setDraft((now) => ({ ...now, limits: { ...now.limits, maxDuration } }))} layout="segmented">
          {durations.map((one) => (
            <FlowChip key={one} value={one}>
              {resourcesMessages.maxDuration[one]}
            </FlowChip>
          ))}
        </FlowChips>
        <FlowChips label={m.ahead} value={draft.limits.horizon} onChange={(horizon) => setDraft((now) => ({ ...now, limits: { ...now.limits, horizon } }))} layout="segmented">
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
        <span className="res-quiet">{m.later}</span>
      </div>
    </div>
  );
}
