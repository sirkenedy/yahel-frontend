import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import { ConsoleDialog, FlowButton, FlowIcon, FlowNotice } from '@yahel/ui';
import type { FlowIconName } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { trailOf } from '../../shared/units';
import type { Unit } from '../../shared/units';
import { notify } from '../../toast';
import { unitsMessages as m } from './messages';
import { refreshUnits } from './queries';
import { isStale, refusalOf } from './refusals';
import { UnitPicker } from './unit-picker';
import { descendantsOf, isNameTaken, moveWhy, totalOf } from './unit-tree';

export interface MoveUnitDialogProps {
  session: AdminSession;
  tenantId: string;
  units: readonly Unit[];
  unit: Unit;
  onClose: () => void;
  onMoved: (unit: Unit) => void;
}

/** Moving a unit, with everything inside it: choose its new parent, then check what changes before it moves. */
export function MoveUnitDialog({ session, tenantId, units, unit, onClose, onMoved }: MoveUnitDialogProps) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<'pick' | 'review'>('pick');
  const [pick, setPick] = useState<string | null>(null);
  const to = units.find((one) => one._id === pick) ?? null;
  const from = units.find((one) => one._id === unit.parentId) ?? null;
  const people = totalOf(unit, units);
  const subUnits = descendantsOf(units, unit._id).length;
  const taken = to ? isNameTaken(units, unit.name, to._id, unit._id) : false;
  const move = useMutation({
    mutationFn: (parentId: string) => session.admin.tenants.units.move(unit._id, parentId),
    onSuccess: async (moved) => {
      if (to) notify(m.move.done(unit.name, trailOf(to, units)));
      onMoved(moved);
      await refreshUnits(queryClient, tenantId);
    },
    onError: (failure) => (isStale(failure, 'move') ? void refreshUnits(queryClient, tenantId) : undefined),
  });
  const failure = move.isError ? (isApiError(move.error) && move.error.code === 'DUPLICATE_RECORD' && to ? m.move.taken(unit.name, to.name) : refusalOf(move.error, 'move')) : null;
  const points: { icon: FlowIconName; text: string }[] = to
    ? [
        { icon: 'people', text: m.move.people(people, subUnits) },
        { icon: 'filter', text: m.move.settings(unit.name, to.name, from?.name ?? '', people > 0) },
        { icon: 'clock', text: m.move.delay },
      ]
    : [];

  return (
    <ConsoleDialog
      isOpen
      onOpenChange={(open) => (open || move.isPending ? undefined : onClose())}
      role="dialog"
      size="md"
      icon="folder-move"
      title={step === 'review' && to ? m.move.reviewTitle(unit.name, to.name) : m.move.title(unit.name)}
      lede={step === 'review' ? m.move.reviewLede : m.move.lede}
      closeLabel={m.close}
      actions={
        step === 'review' && to ? (
          <>
            <FlowButton
              variant="quiet"
              isDisabled={move.isPending}
              onPress={() => {
                move.reset();
                setStep('pick');
              }}
            >
              {m.back}
            </FlowButton>
            <FlowButton variant="primary" isDisabled={taken} isPending={move.isPending} pendingLabel={m.move.pending} onPress={() => (move.isPending ? undefined : move.mutate(to._id))}>
              {m.move.submit}
            </FlowButton>
          </>
        ) : (
          <>
            <FlowButton variant="quiet" onPress={onClose}>
              {m.cancel}
            </FlowButton>
            <FlowButton variant="primary" isDisabled={!to} onPress={() => setStep('review')}>
              {m.continue}
            </FlowButton>
          </>
        )
      }
    >
      {step === 'review' && to ? (
        <div className="units-form">
          <dl className="units-route">
            <div className="units-route__stop">
              <dt>{m.move.from}</dt>
              <dd>{from ? trailOf(from, units) : ''}</dd>
            </div>
            <span className="units-route__arrow" aria-hidden="true">
              <FlowIcon name="arrow-up" />
            </span>
            <div className="units-route__stop">
              <dt>{m.move.to}</dt>
              <dd>{trailOf(to, units)}</dd>
            </div>
          </dl>
          <ul className="units-points">
            {points.map((point) => (
              <li key={point.text}>
                <span className="units-points__icon" aria-hidden="true">
                  <FlowIcon name={point.icon} />
                </span>
                <span>{point.text}</span>
              </li>
            ))}
          </ul>
          {taken ? <FlowNotice tone="warning">{m.move.taken(unit.name, to.name)}</FlowNotice> : null}
          {failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
        </div>
      ) : (
        <div className="units-form">
          <p className="units-now">
            {m.move.nowIn} <strong>{from ? trailOf(from, units) : ''}</strong>
          </p>
          <UnitPicker
            label={m.move.pickerLabel}
            units={units}
            selected={pick}
            onSelect={setPick}
            current={unit.parentId}
            why={moveWhy(unit, units, { guests: m.why.guestsNoSubUnits, here: m.why.hereNow, itself: m.why.itself, inside: m.why.inside })}
          />
        </div>
      )}
    </ConsoleDialog>
  );
}
