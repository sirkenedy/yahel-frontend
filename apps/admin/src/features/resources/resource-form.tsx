import type { Building, BuildingLocations, CreateResourceBody, ResourceCategory, ResourceDetails, ResourceFeature, UpdateResourceBody } from '@yahel/api-client';
import { Choice, ChoiceGroup, FlowChip, FlowChips, FlowTextArea, FlowTextField, ToggleChip } from '@yahel/ui';
import { BuildingChoice } from './building-picker';
import { codeOf } from './failures';
import { resourcesMessages } from './messages';
import { calendarNameOf, LIMITS } from './naming';
import { buildingsOf } from './places';

const m = resourcesMessages.create;

/** A resource as its form holds it. Capacity is text until it is sent, so a half-typed number can be shown. */
export interface ResourceDraft {
  category: ResourceCategory;
  name: string;
  type: string;
  building: string | null;
  floor: string | null;
  section: string;
  capacity: string;
  features: string[];
  description: string;
  note: string;
  showNote: boolean;
}

export type DraftErrors = Partial<Record<'name' | 'capacity' | 'building' | 'floor', string>>;

export const emptyDraft = (building: Building | null): ResourceDraft => ({
  category: 'meeting_space',
  name: '',
  type: '',
  building: building?._id ?? null,
  floor: building?.floors.at(-1)?._id ?? null,
  section: '',
  capacity: '',
  features: [],
  description: '',
  note: '',
  showNote: false,
});

export const draftOf = (resource: ResourceDetails): ResourceDraft => ({
  category: resource.category,
  name: resource.name,
  type: resource.type ?? '',
  building: resource.location.building?._id ?? null,
  floor: resource.location.floor?._id ?? null,
  section: resource.location.section ?? '',
  capacity: resource.capacity ? String(resource.capacity) : '',
  features: resource.features.map((one) => one._id),
  description: resource.description ?? '',
  note: resource.adminNote ?? '',
  showNote: Boolean(resource.adminNote),
});

const capacityOf = (draft: ResourceDraft) => (draft.category === 'meeting_space' ? Number.parseInt(draft.capacity, 10) || null : null);

/**
 * What is wrong with a draft before it is sent, field by field. A meeting space needs a building and a floor; equipment
 * may have neither, or a building alone. Whether the name is free in its building is the server's to say.
 */
export function draftErrors(draft: ResourceDraft, building: Building | null): DraftErrors {
  const errors: DraftErrors = {};
  const isRoom = draft.category === 'meeting_space';
  if (!draft.name.trim()) errors.name = m.nameMissing;
  if (!draft.building) {
    if (isRoom) errors.building = m.buildingMissing;
  } else if (!draft.floor) {
    if (isRoom) errors.floor = m.floorMissing;
  } else if (building && !building.floors.some((floor) => floor._id === draft.floor)) errors.floor = m.floorGone;
  if (draft.category === 'meeting_space' && !capacityOf(draft)) errors.capacity = m.capacityMissing;
  return errors;
}

/** The refusals that belong beside a field, for the add and edit forms; anything else is said above the buttons. */
export function fieldErrorsOf(error: unknown, buildingName: string | null, name: string): DraftErrors {
  switch (codeOf(error)) {
    case 'RESOURCE_NAME_TAKEN':
    case 'DUPLICATE_RECORD':
      return { name: buildingName ? m.nameTaken(buildingName, name) : m.nameTakenOthers(name) };
    case 'ADDRESS_UNAVAILABLE':
      return { name: resourcesMessages.failed.addressUnavailable };
    case 'RESOURCE_CAPACITY_REQUIRED':
      return { capacity: m.capacityMissing };
    case 'RESOURCE_LOCATION_REQUIRED':
      return { building: m.buildingMissing, floor: m.floorMissing };
    case 'FLOOR_NOT_FOUND':
      return { floor: m.floorGone };
    default:
      return {};
  }
}

const trimmed = (text: string) => text.trim() || undefined;

/** `POST /admin/resources` from a draft. Equipment is sent without a capacity, and without a place when it has no building. */
export function createBodyOf(draft: ResourceDraft): CreateResourceBody {
  const capacity = capacityOf(draft);
  return {
    category: draft.category,
    name: draft.name.trim(),
    type: trimmed(draft.type),
    ...(draft.building ? { location: { building: draft.building, floor: draft.floor ?? undefined, section: trimmed(draft.section) } } : {}),
    ...(capacity ? { capacity } : {}),
    features: draft.features,
    description: trimmed(draft.description),
    adminNote: draft.showNote ? trimmed(draft.note) : undefined,
  };
}

/** `PATCH` from an edited draft: only what changed. An emptied text field is sent empty, which clears it; a place taken away is sent as `null`. */
export function updateBodyOf(before: ResourceDraft, after: ResourceDraft): UpdateResourceBody {
  const body: UpdateResourceBody = {};
  if (after.name.trim() !== before.name) body.name = after.name.trim();
  if (after.type.trim() !== before.type) body.type = after.type.trim();
  if (after.building !== before.building || after.floor !== before.floor || after.section.trim() !== before.section) body.location = { building: after.building, floor: after.floor, section: after.section.trim() };
  const capacity = capacityOf(after);
  if (after.category === 'meeting_space' && capacity && String(capacity) !== before.capacity) body.capacity = capacity;
  if (after.description.trim() !== before.description) body.description = after.description.trim();
  if (after.note.trim() !== before.note) body.adminNote = after.note.trim();
  return body;
}

/** The name Calendar will show for a draft, as the client guesses it. */
export function draftCalendarName(draft: ResourceDraft, building: Building | null) {
  const floor = building?.floors.find((one) => one._id === draft.floor) ?? null;
  return calendarNameOf({ building: building?.name ?? null, floor: floor?.name ?? null, section: draft.section, name: draft.name, capacity: capacityOf(draft) });
}

interface FieldsProps {
  draft: ResourceDraft;
  onChange: (patch: Partial<ResourceDraft>) => void;
  errors: DraftErrors;
  tree: BuildingLocations;
  buildings: readonly Building[];
  isDisabled?: boolean;
}

const NO_BUILDING = 'none';

/** Where a resource sits: its building (chips for up to six, the picker above), its floor and the floor section. Equipment may be in no building. */
export function PlaceFields({ draft, onChange, errors, tree, buildings, isDisabled }: FieldsProps) {
  const building = buildings.find((one) => one._id === draft.building) ?? null;
  const isEquipment = draft.category === 'equipment';
  const pick = (id: string) => {
    if (id === NO_BUILDING) return onChange({ building: null, floor: null });
    const next = buildings.find((one) => one._id === id);
    onChange({ building: id, floor: next?.floors.some((floor) => floor._id === draft.floor) ? draft.floor : (next?.floors[0]?._id ?? null) });
  };
  const few = buildingsOf(tree).length <= 6;
  return (
    <>
      {few ? (
        <div className="res-chipfield">
          <FlowChips label={m.building} value={draft.building ?? (isEquipment ? NO_BUILDING : '')} onChange={pick} layout="filter">
            {isEquipment ? (
              <FlowChip value={NO_BUILDING} isDisabled={isDisabled}>
                {m.noBuilding}
              </FlowChip>
            ) : null}
            {buildings.map((one) => (
              <FlowChip key={one._id} value={one._id} isDisabled={isDisabled}>
                {one.name}
              </FlowChip>
            ))}
          </FlowChips>
          {errors.building ? <span className="res-field-error" role="alert">{errors.building}</span> : null}
        </div>
      ) : (
        <>
          <BuildingChoice tree={tree} value={draft.building} onChange={pick} label={m.building} error={errors.building} />
          {isEquipment && draft.building ? (
            <button type="button" className="res-linkbutton" onClick={() => pick(NO_BUILDING)} disabled={isDisabled}>
              {m.removeBuilding}
            </button>
          ) : null}
        </>
      )}
      {isEquipment && !draft.building ? <p className="res-quiet">{m.noBuildingNote}</p> : null}
      {building ? (
        <div className="res-chipfield">
          <FlowChips label={m.floor} value={draft.floor ?? ''} onChange={(floor) => onChange({ floor })} layout={building.floors.length <= 4 ? 'segmented' : 'compact'}>
            {building.floors.map((floor) => (
              <FlowChip key={floor._id} value={floor._id} isDisabled={isDisabled}>
                {floor.name}
              </FlowChip>
            ))}
          </FlowChips>
          {errors.floor ? <span className="res-field-error" role="alert">{errors.floor}</span> : null}
        </div>
      ) : null}
      <FlowTextField label={m.section} labelNote={resourcesMessages.optional} placeholder={m.sectionPlaceholder} value={draft.section} onChange={(section) => onChange({ section: section.slice(0, LIMITS.section) })} maxLength={LIMITS.section} autoComplete="off" isDisabled={isDisabled} />
    </>
  );
}

/** The name and the type, with the type's suggestions. */
export function NameFields({ draft, onChange, errors, isDisabled, suggestions = true }: Pick<FieldsProps, 'draft' | 'onChange' | 'errors' | 'isDisabled'> & { suggestions?: boolean }) {
  return (
    <>
      <FlowTextField label={m.name} placeholder={m.namePlaceholder} value={draft.name} onChange={(name) => onChange({ name: name.slice(0, LIMITS.resourceName) })} maxLength={LIMITS.resourceName} error={errors.name} autoComplete="off" isDisabled={isDisabled} />
      <FlowTextField label={m.type} labelNote={resourcesMessages.optional} placeholder={m.typePlaceholder} value={draft.type} onChange={(type) => onChange({ type: type.slice(0, LIMITS.resourceType) })} maxLength={LIMITS.resourceType} autoComplete="off" isDisabled={isDisabled} />
      {suggestions ? (
        <FlowChips label={m.suggestedTypes} isLabelHidden value={draft.type} onChange={(type) => onChange({ type })} layout="filter">
          {resourcesMessages.typeSuggestions[draft.category].map((type) => (
            <FlowChip key={type} value={type} isDisabled={isDisabled}>
              {type}
            </FlowChip>
          ))}
        </FlowChips>
      ) : null}
    </>
  );
}

/** Capacity, for a meeting space only. */
export function CapacityField({ draft, onChange, errors, isDisabled }: Pick<FieldsProps, 'draft' | 'onChange' | 'errors' | 'isDisabled'>) {
  if (draft.category !== 'meeting_space') return null;
  return (
    <span className="res-capacity">
      <FlowTextField label={m.capacity} placeholder={m.capacityPlaceholder} inputMode="numeric" value={draft.capacity} onChange={(capacity) => onChange({ capacity: capacity.replace(/\D/g, '').slice(0, 4) })} maxLength={4} error={errors.capacity} autoComplete="off" isDisabled={isDisabled} />
    </span>
  );
}

/** The features a resource has, ticked from the organisation's catalogue. */
export function FeatureToggles({ features, chosen, onChange, isDisabled, label = m.features }: { features: readonly ResourceFeature[]; chosen: readonly string[]; onChange: (chosen: string[]) => void; isDisabled?: boolean; label?: string }) {
  if (!features.length) return <p className="res-quiet">{m.noFeatures}</p>;
  return (
    <div className="res-toggles" role="group" aria-label={label}>
      {features.map((feature) => (
        <ToggleChip key={feature._id} isSelected={chosen.includes(feature._id)} isDisabled={isDisabled} onChange={(on) => onChange(on ? [...chosen, feature._id] : chosen.filter((id) => id !== feature._id))}>
          {feature.name}
        </ToggleChip>
      ))}
    </div>
  );
}

/** What people read when they book it, and the note only admins see. */
export function TextFields({ draft, onChange, isDisabled, noteAlways }: Pick<FieldsProps, 'draft' | 'onChange' | 'isDisabled'> & { noteAlways?: boolean }) {
  return (
    <>
      <FlowTextArea label={m.description} labelNote={resourcesMessages.optional} placeholder={m.descriptionPlaceholder} help={m.descriptionHelp} rows={3} value={draft.description} onChange={(description) => onChange({ description: description.slice(0, LIMITS.description) })} maxLength={LIMITS.description} isDisabled={isDisabled} />
      {draft.showNote || noteAlways ? (
        <FlowTextArea label={m.note} labelNote={resourcesMessages.optional} rows={3} value={draft.note} onChange={(note) => onChange({ note: note.slice(0, LIMITS.note) })} maxLength={LIMITS.note} isDisabled={isDisabled} />
      ) : (
        <button type="button" className="res-linkbutton" onClick={() => onChange({ showNote: true })} disabled={isDisabled}>
          {m.addNote}
        </button>
      )}
    </>
  );
}

/** Meeting space or something people borrow. Switching clears the type, whose suggestions differ. */
export function CategoryChoice({ draft, onChange, isDisabled }: Pick<FieldsProps, 'draft' | 'onChange' | 'isDisabled'>) {
  return (
    <ChoiceGroup label={m.kind} value={draft.category} onChange={(category) => onChange({ category, type: '' })} isDisabled={isDisabled}>
      {(['meeting_space', 'equipment'] as const).map((category) => (
        <Choice key={category} value={category} detail={resourcesMessages.categoryDetail[category]}>
          {resourcesMessages.category[category]}
        </Choice>
      ))}
    </ChoiceGroup>
  );
}
