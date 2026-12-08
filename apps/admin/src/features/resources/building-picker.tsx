import type { BuildingLocations } from '@yahel/api-client';
import { ConsolePopover, FlowButton, FlowIcon, SearchField } from '@yahel/ui';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { resourcesMessages } from './messages';
import { buildingsOf, idsOf, isEverywhere, pathTo, pickerRows, placesLabel, placesOf, tickOf } from './places';
import type { PickerRow, Places } from './places';

const m = resourcesMessages.picker;

const labelWords = { all: m.allBuildings, allOf: m.allOf, buildings: m.buildings };

/** What a row says under its name: a building's city, ID and resources; a state's or country's buildings, resources and how many are ticked. */
function detailOf(row: PickerRow, chosen?: ReadonlySet<string>) {
  if (row.building) return [row.building.city, row.building.code, m.resources(row.resourceCount)].filter(Boolean).join(' · ');
  const ticked = chosen ? row.ids.filter((id) => chosen.has(id)).length : 0;
  return [m.buildings(row.buildingCount), ...(row.kind === 'state' ? [m.resources(row.resourceCount)] : []), ...(ticked && ticked < row.ids.length ? [m.selected(ticked)] : [])].join(' · ');
}

interface FoldProps {
  row: PickerRow;
  onToggle: () => void;
}

/** The chevron that opens a country or a state; a building gets a space of the same size, so names line up. */
function Fold({ row, onToggle }: FoldProps) {
  if (row.kind === 'building') return <span className="res-pick__fold-space" aria-hidden="true" />;
  return (
    <button type="button" className="res-pick__fold" aria-expanded={row.isOpen} aria-label={m.show(row.kind === 'country' ? m.statesIn(row.label) : m.buildingsIn(row.label), Boolean(row.isOpen))} onClick={onToggle}>
      <FlowIcon name="chevron-forward" />
    </button>
  );
}

const useFolds = (initial: Iterable<string> = []) => {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set(initial));
  const toggle = (key: string) =>
    setOpen((before) => {
      const next = new Set(before);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return { open, setOpen, toggle };
};

interface BuildingFilterProps {
  tree: BuildingLocations;
  places: Places;
  onChange: (places: Places) => void;
}

/**
 * The Building filter for an organisation with more than six buildings: a button that opens the buildings by country and
 * state, collapsed, with a search. A whole country or state can be ticked without opening it.
 */
export function BuildingFilter({ tree, places, onChange }: BuildingFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [q, setQ] = useState('');
  const folds = useFolds();
  const chosen = idsOf(tree, places);
  const all = buildingsOf(tree);
  const rows = pickerRows(tree, q, folds.open, m.noAddress);
  const filtered = !isEverywhere(places);
  const chosenResources = all.filter((one) => chosen.has(one._id)).reduce((sum, one) => sum + one.resourceCount, 0);
  const label = placesLabel(tree, places, labelWords);
  const set = (ids: Iterable<string>) => onChange(placesOf(tree, new Set(ids)));
  const toggleIds = (ids: readonly string[]) => {
    const next = new Set(chosen);
    const on = tickOf(ids, chosen) !== 'all';
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    set(next);
  };
  const chips = all.filter((one) => chosen.has(one._id));

  return (
    <div className="res-filter">
      <ConsolePopover
        title={m.title}
        icon="building"
        isOpen={isOpen}
        onOpenChange={(next) => {
          setIsOpen(next);
          if (!next) setQ('');
        }}
        isActive={filtered}
        trigger={
          <>
            <span className="ws-console-hidden">{m.triggerPrefix}</span>
            <span className="res-filter__label">{label}</span>
            <span className="res-filter__count">{filtered ? m.resources(chosenResources) : m.buildings(tree.buildingCount)}</span>
          </>
        }
      >
        <span className="res-pick__heading" aria-hidden="true">
          {m.heading}
        </span>
        <SearchField label={m.search} placeholder={m.searchPlaceholder} value={q} onChange={setQ} />
        <div className="res-pick__list" role="group" aria-label={m.heading}>
          {rows.map((row) => {
            const tick = tickOf(row.ids, chosen);
            return (
              <div key={row.key} className="res-pick__line" style={{ '--depth': row.depth } as CSSProperties}>
                <Fold row={row} onToggle={() => folds.toggle(row.key)} />
                <button type="button" role="checkbox" className="res-pick__row" aria-checked={tick === 'all' ? true : tick === 'some' ? 'mixed' : false} aria-label={row.kind === 'building' ? row.label : m.allOf(row.label)} onClick={() => toggleIds(row.ids)}>
                  <span className="res-tick" data-state={tick} aria-hidden="true">
                    <FlowIcon name="check" />
                  </span>
                  <span className="res-pick__text">
                    <span className="res-pick__name" data-kind={row.kind}>
                      {row.label}
                    </span>
                    <span className="res-pick__detail">{detailOf(row, chosen)}</span>
                  </span>
                </button>
              </div>
            );
          })}
          {!rows.length ? <p className="res-pick__none">{m.noMatch(q.trim())}</p> : null}
        </div>
        <div className="res-pick__foot">
          <FlowButton variant="quiet" size="small" onPress={() => set([])}>
            {m.clear}
          </FlowButton>
          <FlowButton variant="primary" size="small" onPress={() => setIsOpen(false)}>
            {filtered ? m.showResources(chosenResources) : m.showAll(tree.resourceCount)}
          </FlowButton>
        </div>
      </ConsolePopover>
      {chips.length ? (
        <ul className="res-filter__chips" aria-label={m.chosen}>
          {chips.slice(0, 3).map((one) => (
            <li key={one._id} className="res-filter__chip">
              {one.name}
              <button type="button" aria-label={m.remove(one.name)} onClick={() => set([...chosen].filter((id) => id !== one._id))}>
                <FlowIcon name="close" />
              </button>
            </li>
          ))}
          {chips.length > 3 ? <li className="res-filter__chip" data-more>{m.andMore(chips.length - 3)}</li> : null}
        </ul>
      ) : null}
      {filtered ? (
        <FlowButton variant="link" onPress={() => set([])}>
          {m.clear}
        </FlowButton>
      ) : null}
    </div>
  );
}

interface BuildingChoiceProps {
  tree: BuildingLocations;
  value: string | null;
  onChange: (buildingId: string) => void;
  label: string;
  error?: string;
}

/** Choosing one building in a form, for an organisation with more than six: the same tree, where a building is picked and a country or state only opens. */
export function BuildingChoice({ tree, value, onChange, label, error }: BuildingChoiceProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [q, setQ] = useState('');
  const folds = useFolds(value ? pathTo(tree, value) : []);
  const current = buildingsOf(tree).find((one) => one._id === value) ?? null;
  const rows = pickerRows(tree, q, folds.open, m.noAddress);
  const shown = current ? [current.name, current.city].filter(Boolean).join(' · ') : m.pickOne;
  return (
    <div className="res-choice">
      <span className="res-field-label" aria-hidden="true">
        {label}
      </span>
      <ConsolePopover
        look="field"
        title={m.pickOne}
        icon="building"
        isOpen={isOpen}
        isInvalid={Boolean(error)}
        onOpenChange={(next) => {
          setIsOpen(next);
          if (next && value) folds.setOpen(new Set(pathTo(tree, value)));
          if (!next) setQ('');
        }}
        triggerLabel={error ? `${label}: ${shown}. ${error}` : `${label}: ${shown}`}
        trigger={<span className="res-filter__label">{shown}</span>}
      >
        <span className="res-pick__heading" aria-hidden="true">
          {label}
        </span>
        <SearchField label={m.search} placeholder={m.searchPlaceholder} value={q} onChange={setQ} />
        <div className="res-pick__list" role="group" aria-label={label}>
          {rows.map((row) => (
            <div key={row.key} className="res-pick__line" style={{ '--depth': row.depth } as CSSProperties}>
              <Fold row={row} onToggle={() => folds.toggle(row.key)} />
              {row.kind === 'building' ? (
                <button
                  type="button"
                  role="radio"
                  className="res-pick__row"
                  aria-checked={row.key === value}
                  onClick={() => {
                    onChange(row.key);
                    setIsOpen(false);
                  }}
                >
                  <span className="res-pick__text">
                    <span className="res-pick__name" data-kind={row.kind}>
                      {row.label}
                    </span>
                    <span className="res-pick__detail">{[row.building?.city, row.building?.code].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="res-pick__check" aria-hidden="true">
                    <FlowIcon name="check" />
                  </span>
                </button>
              ) : (
                <button type="button" className="res-pick__row" aria-expanded={row.isOpen} onClick={() => folds.toggle(row.key)}>
                  <span className="res-pick__text">
                    <span className="res-pick__name" data-kind={row.kind}>
                      {row.label}
                    </span>
                    <span className="res-pick__detail">{detailOf(row)}</span>
                  </span>
                </button>
              )}
            </div>
          ))}
          {!rows.length ? <p className="res-pick__none">{m.noMatch(q.trim())}</p> : null}
        </div>
      </ConsolePopover>
      {error ? (
        <span className="res-field-error" role="alert">
          <FlowIcon name="alert" />
          {error}
        </span>
      ) : null}
    </div>
  );
}
