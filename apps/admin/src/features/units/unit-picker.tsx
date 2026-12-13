import { FlowIcon, SearchField } from '@yahel/ui';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { Unit } from '../../shared/units';
import { unitsMessages as m } from './messages';
import { UnitIcon } from '../../shared/unit-icon';
import { rowsOf } from './unit-tree';

export interface UnitPickerProps {
  /** Names the choice: "Parent unit". */
  label: string;
  units: readonly Unit[];
  selected: string | null;
  onSelect: (id: string) => void;
  /** Why a unit can't be picked, shown under its name; `null` when it can. */
  why: (unit: Unit) => string | null;
  /** The unit tagged Current: where the thing being placed is now. */
  current?: string | null;
}

/** The units as a tree to pick one from, each that can't be picked off with the reason under its name, searchable by name. */
export function UnitPicker({ label, units, selected, onSelect, why, current }: UnitPickerProps) {
  const [q, setQ] = useState('');
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const rows = rowsOf(units, { q, closed });
  const toggle = (id: string) =>
    setClosed((before) => {
      const next = new Set(before);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="units-picker">
      <SearchField label={m.searchUnits} placeholder={m.searchUnits} value={q} onChange={setQ} />
      <div className="units-picker__list" role="radiogroup" aria-label={label}>
        {rows.length ? (
          rows.map(({ unit, depth, kind, kids, isOpen, place }) => {
            const reason = why(unit);
            return (
              <div key={unit._id} className="units-picker__row" style={{ '--depth': depth } as CSSProperties}>
                {kids && !place ? (
                  <button type="button" className="units-chevron" aria-expanded={isOpen} aria-label={m.toggle(unit.name, isOpen)} onClick={() => toggle(unit._id)}>
                    <FlowIcon name="chevron-forward" />
                  </button>
                ) : (
                  <span className="units-chevron-space" aria-hidden="true" />
                )}
                <button type="button" role="radio" aria-checked={selected === unit._id} disabled={Boolean(reason)} className="units-picker__unit" onClick={() => onSelect(unit._id)}>
                  <span className="units-picker__radio" aria-hidden="true" />
                  <UnitIcon kind={kind} size="small" />
                  <span className="units-picker__text">
                    <span className="units-picker__name">{unit.name}</span>
                    {place ? <span className="units-picker__sub">{m.inPath(place)}</span> : null}
                    {reason ? <span className="units-picker__sub">{reason}</span> : null}
                  </span>
                  {current === unit._id ? <span className="units-tag">{m.current}</span> : null}
                </button>
              </div>
            );
          })
        ) : (
          <p className="units-picker__none">{m.noUnitsMatch}</p>
        )}
      </div>
    </div>
  );
}
