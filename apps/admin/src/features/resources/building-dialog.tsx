import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Building, BuildingLocationInput, Country, CreateBuildingBody, UpdateBuildingBody } from '@yahel/api-client';
import { ConsoleDialog, FlowButton, FlowIcon, FlowNotice, FlowSearchSelect, FlowSelect, FlowTextField } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { codeOf, failureOf } from './failures';
import { resourcesMessages } from './messages';
import { buildingCodeOf, cleanCode, isCodeValid, LIMITS, nextFloorName, sameFloor } from './naming';
import { closeUnless } from './parts';
import { postalWordOf, stateWordOf, timeZoneLabel } from './places';
import { countriesQuery, countsQuery, resourcesKey, statesQuery, useRefreshResources } from './queries';

const m = resourcesMessages.building;

export type BuildingDialogMode = 'add' | 'edit' | 'address';

interface Draft {
  name: string;
  /** `null` until the admin changes it: a new building's ID is then made from its name. */
  code: string | null;
  codeOpen: boolean;
  description: string;
  descriptionOpen: boolean;
  country: string;
  state: string;
  city: string;
  street: string;
  area: string;
  postalCode: string;
  moreOpen: boolean;
  pin: { lat: string; lng: string } | null;
  timeZone: string;
  floors: { _id?: string; name: string }[];
  custom: string;
}

type Errors = Partial<Record<'name' | 'code' | 'country' | 'state' | 'city' | 'timeZone' | 'pin' | 'floors', string>>;

const draftOf = (building: Building | null): Draft => ({
  name: building?.name ?? '',
  code: building ? building.code : null,
  codeOpen: false,
  description: building?.description ?? '',
  descriptionOpen: Boolean(building?.description),
  country: building?.location?.country ?? '',
  state: building?.location?.state ?? '',
  city: building?.location?.city ?? '',
  street: building?.location?.street ?? '',
  area: building?.location?.area ?? '',
  postalCode: building?.location?.postalCode ?? '',
  moreOpen: Boolean(building?.location?.street || building?.location?.area || building?.location?.postalCode || building?.location?.pin),
  pin: building?.location?.pin ? { lat: String(building.location.pin.lat), lng: String(building.location.pin.lng) } : null,
  timeZone: building?.timeZone ?? '',
  floors: building ? building.floors.map((floor) => ({ _id: floor._id, name: floor.name })) : [{ name: m.groundFloor }, { name: m.floorN(1) }],
  custom: '',
});

const zonesOf = (country: Country | undefined) => (country?.timezones ?? []).map((zone) => zone.zoneName).filter(Boolean);

const pinOf = (pin: Draft['pin']) => {
  if (!pin) return undefined;
  const lat = Number(pin.lat);
  const lng = Number(pin.lng);
  return pin.lat.trim() && pin.lng.trim() && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};

const locationOf = (draft: Draft): BuildingLocationInput => {
  const pin = pinOf(draft.pin);
  return {
    country: draft.country,
    ...(draft.state ? { state: draft.state } : {}),
    city: draft.city.trim(),
    ...(draft.street.trim() ? { street: draft.street.trim() } : {}),
    ...(draft.area.trim() ? { area: draft.area.trim() } : {}),
    ...(draft.postalCode.trim() ? { postalCode: draft.postalCode.trim() } : {}),
    ...(pin ? { pin } : {}),
  };
};

/** What is wrong before anything is sent. A state is needed only where the country has states. */
function errorsOf(draft: Draft, mode: BuildingDialogMode, hasStates: boolean, stateWord: string, zones: readonly string[]): Errors {
  const errors: Errors = {};
  if (mode !== 'address') {
    if (!draft.name.trim()) errors.name = m.errors.name;
    if (draft.code !== null && !isCodeValid(draft.code)) errors.code = m.errors.code;
    if (!draft.floors.length) errors.floors = m.errors.floors;
  }
  if (!draft.country) errors.country = m.errors.country;
  else {
    if (hasStates && !draft.state) errors.state = m.errors.state(stateWord);
    if (!draft.timeZone || (zones.length && !zones.includes(draft.timeZone))) errors.timeZone = m.errors.timeZone;
  }
  if (!draft.city.trim()) errors.city = m.errors.city;
  if (pinOf(draft.pin) === null) errors.pin = m.pinBad;
  return errors;
}

interface BuildingDialogProps {
  session: AdminSession;
  tenantId: string;
  mode: BuildingDialogMode;
  building: Building | null;
  /** The organisation's first building: once added, the list moves on to its rooms. */
  isFirst?: boolean;
  onClose: () => void;
  onAdded?: (building: Building) => void;
}

/** Adding a building, editing it with its floors, or just its address (from the missing-address warning or the row's menu). */
export function BuildingDialog({ session, tenantId, mode, building, isFirst = false, onClose, onAdded }: BuildingDialogProps) {
  const queryClient = useQueryClient();
  const refresh = useRefreshResources(tenantId);
  const countries = useQuery(countriesQuery(session, tenantId));
  // Editing the address alone shows the whole address, as board 26 does; elsewhere the optional part waits behind its link.
  const [draft, setDraft] = useState<Draft>(() => ({ ...draftOf(building), ...(mode === 'address' ? { moreOpen: true } : {}) }));
  const [errors, setErrors] = useState<Errors>({});
  const [tried, setTried] = useState(false);
  const states = useQuery(statesQuery(session, tenantId, draft.country));
  const used = useQuery({ ...countsQuery(session, tenantId, { buildingIds: building ? [building._id] : [] }), enabled: Boolean(building) && mode === 'edit' });
  const country = countries.data?.find((one) => one.isoCode === draft.country);
  const zones = zonesOf(country);
  const stateWord = stateWordOf(draft.country || null);
  const hasStates = Boolean(states.data?.length);
  const usedOn = (floorId?: string) => (floorId ? (used.data?.byFloor?.find((one) => one.floorId === floorId)?.count ?? 0) : 0);

  const change = (patch: Partial<Draft>) => {
    setDraft((now) => {
      const next = { ...now, ...patch };
      if (tried) setErrors(errorsOf(next, mode, hasStates, stateWord, zones));
      return next;
    });
    save.reset();
  };
  const pickCountry = (iso: string) => {
    const picked = countries.data?.find((one) => one.isoCode === iso);
    const zoneList = zonesOf(picked);
    change({ country: iso, state: iso === draft.country ? draft.state : '', timeZone: iso === draft.country && draft.timeZone ? draft.timeZone : (zoneList[0] ?? '') });
  };

  const save = useMutation({
    mutationFn: () => {
      const location = locationOf(draft);
      if (mode === 'add') {
        const body: CreateBuildingBody = {
          name: draft.name.trim(),
          ...(draft.code ? { code: draft.code } : {}),
          ...(draft.description.trim() ? { description: draft.description.trim() } : {}),
          location,
          timeZone: draft.timeZone,
          floors: draft.floors.map((floor) => ({ name: floor.name })),
        };
        return session.admin.tenants.buildings.create(body);
      }
      const before = draftOf(building);
      const body: UpdateBuildingBody = { location, timeZone: draft.timeZone };
      if (mode === 'edit') {
        if (draft.name.trim() !== before.name) body.name = draft.name.trim();
        if (draft.code !== before.code && draft.code) body.code = draft.code;
        if (draft.description.trim() !== before.description) body.description = draft.description.trim();
        if (JSON.stringify(draft.floors) !== JSON.stringify(before.floors)) body.floors = draft.floors;
      }
      return session.admin.tenants.buildings.update(building!._id, body);
    },
    onSuccess: async (saved) => {
      notify(mode === 'add' ? m.added(saved.name, saved.floors.length, isFirst) : mode === 'address' ? m.addressSaved(saved.name) : m.saved(saved.name));
      queryClient.setQueryData([...resourcesKey(tenantId), 'building', saved._id], saved);
      onClose();
      if (mode === 'add') onAdded?.(saved);
      await refresh();
    },
    onError: (error) => {
      const code = codeOf(error);
      if (code === 'BUILDING_NAME_TAKEN') setErrors({ name: m.errors.nameTaken(draft.name.trim()) });
      else if (code === 'BUILDING_CODE_TAKEN') {
        const taken = draft.code ?? buildingCodeOf(draft.name);
        setDraft((now) => ({ ...now, code: taken, codeOpen: true }));
        setErrors({ code: m.errors.codeTaken(taken) });
      }
    },
  });
  const submit = () => {
    if (save.isPending) return;
    setTried(true);
    const found = errorsOf(draft, mode, hasStates, stateWord, zones);
    setErrors(found);
    if (!Object.keys(found).length) save.mutate();
  };
  const fieldRefusal = ['BUILDING_NAME_TAKEN', 'BUILDING_CODE_TAKEN'].includes(codeOf(save.error) ?? '');
  const busy = save.isPending;
  const nextFloor = draft.custom.trim() || nextFloorName(draft.floors.map((floor) => floor.name));
  const addFloor = () => {
    if (draft.floors.some((floor) => sameFloor(floor.name, nextFloor))) return setErrors({ ...errors, floors: m.floorTaken(nextFloor) });
    setErrors({ ...errors, floors: undefined });
    change({ floors: [...draft.floors, { name: nextFloor.slice(0, LIMITS.floorName) }], custom: '' });
  };
  const shownCode = draft.code ?? buildingCodeOf(draft.name);
  const title = mode === 'add' ? m.addTitle : mode === 'address' ? m.addressTitle(building?.name ?? '') : m.editTitle(building?.name ?? '');
  const startPin = () => change({ pin: { lat: country?.latitude ?? '', lng: country?.longitude ?? '' } });

  return (
    <ConsoleDialog
      actionSize="console"
      isOpen
      role="dialog"
      size="lg"
      onOpenChange={closeUnless(busy, onClose)}
      icon="building"
      title={title}
      lede={mode === 'address' ? m.addressLede : m.lede}
      closeLabel={resourcesMessages.close}
      actions={
        <>
          {tried && mode !== 'address' && Object.values(errors).some(Boolean) ? (
            <span className="res-form-problem" role="alert">
              {m.errors.fix}
            </span>
          ) : null}
          <FlowButton variant="quiet" onPress={onClose} isDisabled={busy}>
            {resourcesMessages.cancel}
          </FlowButton>
          <FlowButton variant="primary" onPress={submit} isPending={busy} pendingLabel={m.pending}>
            {mode === 'add' ? m.addSubmit : resourcesMessages.save}
          </FlowButton>
        </>
      }
    >
      <div className="res-form res-building">
        {save.isError && !fieldRefusal ? <FlowNotice tone="danger">{failureOf(save.error)}</FlowNotice> : null}
        {mode !== 'address' ? (
          <section className="res-building__section">
            <FlowTextField label={m.name} placeholder={m.namePlaceholder} value={draft.name} onChange={(name) => change({ name: name.slice(0, LIMITS.buildingName) })} maxLength={LIMITS.buildingName} error={errors.name} autoComplete="off" isDisabled={busy} />
            {draft.codeOpen ? (
              <FlowTextField label={m.code} help={m.codeHelp} value={draft.code ?? shownCode} onChange={(typed) => change({ code: cleanCode(typed) })} maxLength={LIMITS.buildingCode} error={errors.code} autoComplete="off" isDisabled={busy} />
            ) : (
              <p className="res-quiet res-building__code">
                <span>
                  {m.code} <b>{shownCode || m.codeFromName}</b>
                </span>
                <span aria-hidden="true">·</span>
                <button type="button" className="res-linkbutton" onClick={() => change({ codeOpen: true, code: shownCode })} aria-label={`${m.codeChange} ${m.code}`} disabled={busy}>
                  {m.codeChange}
                </button>
              </p>
            )}
            {draft.descriptionOpen ? (
              <FlowTextField label={m.description} labelNote={resourcesMessages.optional} placeholder={m.descriptionPlaceholder} value={draft.description} onChange={(description) => change({ description: description.slice(0, LIMITS.buildingDescription) })} maxLength={LIMITS.buildingDescription} autoComplete="off" isDisabled={busy} />
            ) : (
              <button type="button" className="res-linkbutton" onClick={() => change({ descriptionOpen: true })} disabled={busy}>
                <FlowIcon name="plus" />
                {m.addDescription}
              </button>
            )}
          </section>
        ) : null}
        <section className="res-building__section" aria-labelledby={mode === 'address' ? undefined : 'res-building-location'}>
          {mode !== 'address' ? (
            <h3 id="res-building-location" className="res-building__heading">
              {m.location}
            </h3>
          ) : null}
          {countries.isError ? (
            <FlowNotice tone="danger" actions={<FlowButton onPress={() => void countries.refetch()}>{resourcesMessages.tryAgain}</FlowButton>}>
              {m.referenceFailed}
            </FlowNotice>
          ) : null}
          <FlowSearchSelect
            label={m.country}
            items={(countries.data ?? []).map((one) => ({ id: one.isoCode, label: one.name, leading: <span aria-hidden="true">{one.flag}</span>, detail: one.isoCode, textValue: `${one.name} ${one.isoCode}` }))}
            value={draft.country}
            onChange={pickCountry}
            placeholder={m.chooseCountry}
            searchLabel={m.countrySearch}
            searchPlaceholder={m.countrySearchPlaceholder}
            emptyText={m.countryNone}
            error={errors.country}
            isDisabled={busy}
          />
          <div className="res-two">
            <FlowTextField label={m.city} value={draft.city} onChange={(city) => change({ city: city.slice(0, LIMITS.city) })} maxLength={LIMITS.city} error={errors.city} autoComplete="off" isDisabled={busy} />
            {draft.country && states.data && !states.data.length ? (
              <p className="res-quiet res-building__nostates">{m.noStates}</p>
            ) : (
              <FlowSearchSelect
                label={stateWord}
                items={(states.data ?? []).map((one) => ({ id: one.isoCode, label: one.name }))}
                value={draft.state}
                onChange={(state) => change({ state })}
                placeholder={draft.country ? m.chooseState(stateWord) : m.stateFirst}
                searchLabel={m.stateSearch(stateWord)}
                searchPlaceholder={m.countrySearchPlaceholder}
                emptyText={m.countryNone}
                error={errors.state}
                isDisabled={busy || !draft.country}
              />
            )}
          </div>
          {country && zones.length > 1 ? (
            <FlowSelect label={m.timeZone} value={draft.timeZone} onChange={(timeZone) => change({ timeZone })} error={errors.timeZone} isDisabled={busy}>
              {zones.map((zone) => (
                <option key={zone} value={zone}>
                  {timeZoneLabel(zone)} · {zone}
                </option>
              ))}
            </FlowSelect>
          ) : (
            <p className="res-quiet res-building__zone">
              <FlowIcon name="clock" />
              <span>{country && draft.timeZone ? m.timeZoneLine(timeZoneLabel(draft.timeZone), country.name) : m.timeZoneFromCountry}</span>
            </p>
          )}
          {errors.timeZone && zones.length <= 1 ? (
            <span className="res-field-error" role="alert">
              {errors.timeZone}
            </span>
          ) : null}
          {draft.moreOpen ? (
            <div className="res-form">
              <FlowTextField label={m.street} labelNote={resourcesMessages.optional} placeholder={m.streetPlaceholder} value={draft.street} onChange={(street) => change({ street: street.slice(0, LIMITS.street) })} maxLength={LIMITS.street} autoComplete="off" isDisabled={busy} />
              <div className="res-two">
                <FlowTextField label={m.area} labelNote={resourcesMessages.optional} placeholder={m.areaPlaceholder} value={draft.area} onChange={(area) => change({ area: area.slice(0, LIMITS.area) })} maxLength={LIMITS.area} autoComplete="off" isDisabled={busy} />
                <FlowTextField label={postalWordOf(draft.country || null, m.postal)} labelNote={resourcesMessages.optional} value={draft.postalCode} onChange={(postalCode) => change({ postalCode: postalCode.slice(0, LIMITS.postalCode) })} maxLength={LIMITS.postalCode} autoComplete="off" isDisabled={busy} />
              </div>
              {draft.pin ? (
                <div className="res-pin" role="group" aria-label={m.pin}>
                  <p className="res-quiet">{m.pinNote(country?.name ?? null)}</p>
                  <div className="res-two">
                    <FlowTextField label={m.latitude} inputMode="decimal" value={draft.pin.lat} onChange={(lat) => change({ pin: { lat: lat.slice(0, 12), lng: draft.pin?.lng ?? '' } })} isInvalid={Boolean(errors.pin)} autoComplete="off" isDisabled={busy} />
                    <FlowTextField label={m.longitude} inputMode="decimal" value={draft.pin.lng} onChange={(lng) => change({ pin: { lat: draft.pin?.lat ?? '', lng: lng.slice(0, 12) } })} isInvalid={Boolean(errors.pin)} autoComplete="off" isDisabled={busy} />
                  </div>
                  {errors.pin ? (
                    <span className="res-field-error" role="alert">
                      {errors.pin}
                    </span>
                  ) : null}
                  <span className="res-pin__buttons">
                    <FlowButton variant="link" onPress={startPin} isDisabled={busy}>
                      {m.pinReset}
                    </FlowButton>
                    <FlowButton variant="link" onPress={() => change({ pin: null })} isDisabled={busy}>
                      {m.pinRemove}
                    </FlowButton>
                  </span>
                </div>
              ) : (
                <button type="button" className="res-linkbutton" onClick={startPin} disabled={busy}>
                  <FlowIcon name="pin" />
                  {m.pinAdd}
                </button>
              )}
            </div>
          ) : (
            <button type="button" className="res-linkbutton" onClick={() => change({ moreOpen: true })} disabled={busy}>
              <FlowIcon name="plus" />
              {m.more}
            </button>
          )}
        </section>
        {mode !== 'address' ? (
          <section className="res-building__section" aria-labelledby="res-building-floors">
            <h3 id="res-building-floors" className="res-building__heading">
              {m.floors}
            </h3>
            <p className="res-quiet res-building__floorsabout">{m.floorsAbout}</p>
            <ul className="res-floors" aria-label={m.floorList}>
              {draft.floors.map((floor, index) => {
                const count = usedOn(floor._id);
                return (
                  <li key={floor._id ?? `new-${index}`} className="res-floors__floor">
                    <span>{floor.name}</span>
                    {count ? (
                      <span className="res-floors__lock" title={m.floorUsed(count)}>
                        <FlowIcon name="lock" />
                        <span className="ws-console-hidden">{m.floorUsed(count)}</span>
                      </span>
                    ) : (
                      <button type="button" aria-label={m.removeFloor(floor.name)} onClick={() => change({ floors: draft.floors.filter((_, at) => at !== index) })} disabled={busy}>
                        <FlowIcon name="close" />
                      </button>
                    )}
                  </li>
                );
              })}
              <li>
                <FlowButton variant="quiet" size="small" icon="plus" onPress={addFloor} isDisabled={busy}>
                  {draft.custom.trim() ? m.addFloor(draft.custom.trim()) : m.nextFloor}
                </FlowButton>
              </li>
            </ul>
            <span className="res-building__custom">
              <FlowTextField
                label={m.customFloor}
                placeholder={m.customFloorPlaceholder}
                value={draft.custom}
                onChange={(custom) => change({ custom: custom.slice(0, LIMITS.floorName) })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && draft.custom.trim()) addFloor();
                }}
                maxLength={LIMITS.floorName}
                autoComplete="off"
                isDisabled={busy}
              />
            </span>
            {errors.floors ? (
              <span className="res-field-error" role="alert">
                {errors.floors}
              </span>
            ) : null}
          </section>
        ) : null}
      </div>
    </ConsoleDialog>
  );
}
