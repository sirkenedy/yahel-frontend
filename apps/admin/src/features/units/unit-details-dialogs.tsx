import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import { ConsoleDialog, FlowButton, FlowNotice, FlowTextField } from '@yahel/ui';
import { useId, useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { ORGANISATION_UNIT, trailOf } from '../../shared/units';
import type { Unit } from '../../shared/units';
import { notify } from '../../toast';
import { unitsMessages as m } from './messages';
import { refreshUnits } from './queries';
import { isStale, refusalOf } from './refusals';
import { UnitPicker } from './unit-picker';
import { isNameTaken } from './unit-tree';

export const NAME_MAX = 60;
export const DESCRIPTION_MAX = 150;

interface DetailsFieldsProps {
  name: string;
  description: string;
  onName: (name: string) => void;
  onDescription: (description: string) => void;
  error: string | null;
  isDisabled: boolean;
}

/** A unit's name and description, each with how much of its limit is used. */
function DetailsFields({ name, description, onName, onDescription, error, isDisabled }: DetailsFieldsProps) {
  return (
    <>
      <FlowTextField label={m.name} value={name} onChange={(next) => onName(next.slice(0, NAME_MAX))} maxLength={NAME_MAX} help={m.counter(name.length, NAME_MAX)} error={error ?? undefined} autoComplete="off" isDisabled={isDisabled} />
      <FlowTextField label={m.description} labelNote={m.optional} value={description} onChange={(next) => onDescription(next.slice(0, DESCRIPTION_MAX))} maxLength={DESCRIPTION_MAX} help={m.counter(description.length, DESCRIPTION_MAX)} autoComplete="off" isDisabled={isDisabled} />
    </>
  );
}

interface DialogBase {
  session: AdminSession;
  tenantId: string;
  units: readonly Unit[];
  onClose: () => void;
}

const closeUnless = (busy: boolean, onClose: () => void) => (open: boolean) => (open || busy ? undefined : onClose());

/** Creating a unit: its name, description and the unit it goes inside, which can be changed in a tree where Guests is off. */
export function CreateUnitDialog({ session, tenantId, units, parentId, onClose, onCreated }: DialogBase & { parentId: string; onCreated: (unit: Unit) => void }) {
  const queryClient = useQueryClient();
  const insideId = useId();
  const [step, setStep] = useState<'form' | 'pick'>('form');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [parent, setParent] = useState(parentId);
  const [pick, setPick] = useState<string | null>(parentId);
  const [error, setError] = useState<string | null>(null);
  const parentUnit = units.find((unit) => unit._id === parent) ?? units[0]!;
  const create = useMutation({
    mutationFn: () => session.admin.tenants.units.create({ name: name.trim(), description: description.trim() || undefined, parentId: parent === ORGANISATION_UNIT ? undefined : parent }),
    onSuccess: async (created) => {
      notify(m.creating.done(created.name, trailOf(parentUnit, units)));
      onCreated(created);
      await refreshUnits(queryClient, tenantId);
    },
    onError: (failure) => {
      if (isApiError(failure) && failure.code === 'DUPLICATE_RECORD') setError(m.creating.taken(name.trim(), parentUnit.name));
      if (isStale(failure, 'create')) void refreshUnits(queryClient, tenantId);
    },
  });
  const submit = () => {
    if (create.isPending) return;
    if (!name.trim()) return setError(m.nameMissing);
    if (isNameTaken(units, name, parent)) return setError(m.creating.taken(name.trim(), parentUnit.name));
    create.mutate();
  };
  const failure = create.isError && !(isApiError(create.error) && create.error.code === 'DUPLICATE_RECORD') ? refusalOf(create.error, 'create') : null;
  const crumbs: string[] = [];
  for (let at: Unit | undefined = parentUnit; at && crumbs.length <= units.length; at = at.parentId ? units.find((one) => one._id === at!.parentId) : undefined) crumbs.unshift(at.name);

  return (
    <ConsoleDialog
      isOpen
      onOpenChange={closeUnless(create.isPending, onClose)}
      role="dialog"
      size="md"
      icon="unit"
      title={step === 'pick' ? m.creating.pickTitle : m.creating.title}
      lede={step === 'pick' ? m.creating.pickLede : m.creating.lede}
      closeLabel={m.close}
      actions={
        step === 'pick' ? (
          <>
            <FlowButton variant="quiet" onPress={() => setStep('form')}>
              {m.back}
            </FlowButton>
            <FlowButton
              variant="primary"
              isDisabled={!pick}
              onPress={() => {
                if (!pick) return;
                setParent(pick);
                setError(null);
                create.reset();
                setStep('form');
              }}
            >
              {m.creating.putHere}
            </FlowButton>
          </>
        ) : (
          <>
            <FlowButton variant="quiet" onPress={onClose} isDisabled={create.isPending}>
              {m.cancel}
            </FlowButton>
            <FlowButton variant="primary" onPress={submit} isDisabled={!name.trim()} isPending={create.isPending} pendingLabel={m.creating.pending}>
              {m.creating.submit}
            </FlowButton>
          </>
        )
      }
    >
      {step === 'pick' ? (
        <UnitPicker label={m.creating.parentLabel} units={units} selected={pick} onSelect={setPick} why={(unit) => (unit.isGuest ? m.why.guestsNoSubUnits : null)} />
      ) : (
        <div className="units-form">
          {failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
          <DetailsFields
            name={name}
            description={description}
            onName={(next) => {
              setName(next);
              setError(null);
            }}
            onDescription={setDescription}
            error={error}
            isDisabled={create.isPending}
          />
          <div className="units-inside">
            <span id={insideId} className="units-inside__label">
              {m.creating.inside}
            </span>
            <div className="units-inside__box" role="group" aria-labelledby={insideId}>
              <span className="units-inside__crumbs">
                {crumbs.map((crumb, index) => (
                  <span key={`${crumb}-${index}`} className="units-inside__crumb" data-last={index === crumbs.length - 1 || undefined}>
                    {crumb}
                    {index < crumbs.length - 1 ? <span aria-hidden="true"> › </span> : null}
                  </span>
                ))}
              </span>
              <FlowButton
                variant="quiet"
                size="small"
                aria-label={m.creating.changeLabel}
                isDisabled={create.isPending}
                onPress={() => {
                  setPick(parent);
                  setStep('pick');
                }}
              >
                {m.creating.change}
              </FlowButton>
            </div>
            <span className="units-inside__help">{m.creating.startsWith}</span>
          </div>
        </div>
      )}
    </ConsoleDialog>
  );
}

/** Changing a unit's name and description; its people, sub-units and settings stay. Only what changed is sent. */
export function EditUnitDialog({ session, tenantId, units, unit, onClose }: DialogBase & { unit: Unit }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(unit.name);
  const [description, setDescription] = useState(unit.description ?? '');
  const [error, setError] = useState<string | null>(null);
  const parent = units.find((one) => one._id === unit.parentId);
  const changed = { name: name.trim() !== unit.name ? name.trim() : undefined, description: description.trim() !== (unit.description ?? '') ? description.trim() : undefined };
  const save = useMutation({
    mutationFn: () => session.admin.tenants.units.update(unit._id, changed),
    onSuccess: async (saved) => {
      notify(m.edit.done(saved.name));
      onClose();
      await refreshUnits(queryClient, tenantId);
    },
    onError: (failure) => {
      if (isApiError(failure) && failure.code === 'DUPLICATE_RECORD') setError(m.edit.taken(name.trim(), parent?.name ?? ''));
      if (isStale(failure, 'edit')) void refreshUnits(queryClient, tenantId);
    },
  });
  const submit = () => {
    if (save.isPending) return;
    if (!name.trim()) return setError(m.nameMissing);
    if (isNameTaken(units, name, unit.parentId, unit._id)) return setError(m.edit.taken(name.trim(), parent?.name ?? ''));
    if (changed.name === undefined && changed.description === undefined) return onClose();
    save.mutate();
  };
  const failure = save.isError && !(isApiError(save.error) && save.error.code === 'DUPLICATE_RECORD') ? refusalOf(save.error, 'edit') : null;

  return (
    <ConsoleDialog
      isOpen
      onOpenChange={closeUnless(save.isPending, onClose)}
      role="dialog"
      size="md"
      icon="pencil"
      title={m.edit.title(unit.name)}
      lede={m.edit.lede}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={save.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="primary" onPress={submit} isPending={save.isPending} pendingLabel={m.edit.pending}>
            {m.edit.save}
          </FlowButton>
        </>
      }
    >
      <div className="units-form">
        {failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
        <DetailsFields
          name={name}
          description={description}
          onName={(next) => {
            setName(next);
            setError(null);
          }}
          onDescription={setDescription}
          error={error}
          isDisabled={save.isPending}
        />
      </div>
    </ConsoleDialog>
  );
}
