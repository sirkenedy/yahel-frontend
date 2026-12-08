import type { GroupAccessType } from '@yahel/api-client';
import { Choice, ChoiceGroup, FlowChip, FlowChips, FlowIcon, FlowSwitch } from '@yahel/ui';
import type { ConsoleIconName } from '@yahel/ui';
import { useId, useState } from 'react';
import { accessTypes, cellsOf, isLocked, joinPolicies, permissions, presetOf, toggleCell, typeOf, widest, audiences } from './access';
import type { AccessBundle, AccessPreset } from './access';
import { GroupTile } from './group-tile';
import { groupsMessages as m } from './messages';

export const typeIcons: Record<GroupAccessType, ConsoleIconName> = { public: 'globe', team: 'people-outline', announcement_only: 'megaphone', restricted: 'lock', custom: 'sliders' };

/** An access type with its icon and what it means. */
export function AccessTypeLine({ type, organisation, eyebrow }: { type: GroupAccessType; organisation: string; eyebrow?: string }) {
  return (
    <div className="groups-type">
      <GroupTile icon={typeIcons[type]} />
      <span className="groups-type__text">
        {eyebrow ? <span className="groups-eyebrow">{eyebrow}</span> : null}
        <span className="groups-type__name">{m.type[type]}</span>
        <span className="groups-type__detail">{m.typeDetail(type, organisation)}</span>
      </span>
    </div>
  );
}

/** Who can do what, as a grid: editable ticks, or the settings as they are. */
export function AccessGrid({ bundle, organisation, isSecurity, onChange }: { bundle: AccessBundle; organisation: string; isSecurity: boolean; onChange?: (next: AccessBundle) => void }) {
  const set = (next: AccessBundle['accessSettings']) => onChange?.({ ...bundle, accessSettings: next });
  return (
    <div className="groups-grid-wrap">
      <table className="groups-grid" data-readonly={onChange ? undefined : true}>
        <thead>
          <tr>
            <td />
            {audiences.map((audience) => (
              <th key={audience} scope="col" title={m.access.audienceFull(audience, organisation)}>
                {m.access.audience[audience]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {permissions.map((permission) => {
            const [label, detail] = m.access.permission[permission];
            return (
              <tr key={permission}>
                <th scope="row">
                  <span className="groups-grid__label">{label}</span>
                  <span className="groups-grid__detail">{detail}</span>
                </th>
                {audiences.map((audience) => {
                  if (!cellsOf[permission].includes(audience)) return <td key={audience} />;
                  const on = Boolean(bundle.accessSettings[permission]?.[audience]);
                  const fixed = isLocked(permission, audience, isSecurity);
                  const name = m.access.cell(label, m.access.audienceFull(audience, organisation), fixed);
                  if (!onChange)
                    return (
                      <td key={audience}>
                        <span className="groups-grid__mark" data-on={on || undefined} role="img" aria-label={`${name}: ${on ? m.access.allowed : m.access.notAllowed}`}>
                          {on ? <FlowIcon name="check" /> : '–'}
                        </span>
                      </td>
                    );
                  return (
                    <td key={audience}>
                      <label className="groups-cell" data-fixed={fixed || undefined}>
                        <input type="checkbox" aria-label={name} checked={on} disabled={fixed} onChange={() => set(toggleCell(bundle.accessSettings, permission, audience, isSecurity))} />
                        <span className="groups-cell__box" aria-hidden="true">
                          <FlowIcon name="check" />
                        </span>
                      </label>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The access settings to choose from: a preset, the grid, who can join and external members. */
export function AccessEditor({ bundle, organisation, isSecurity, onChange }: { bundle: AccessBundle; organisation: string; isSecurity: boolean; onChange: (next: AccessBundle) => void }) {
  const [custom, setCustom] = useState(false);
  const type = custom ? 'custom' : typeOf(bundle);
  const change = (next: AccessBundle) => {
    setCustom(false);
    onChange(next);
  };
  const ids = { external: useId(), byOwners: useId(), locked: useId() };
  const external = bundle.allowExternalMembers && !isSecurity;
  return (
    <div className="groups-editor">
      <section className="groups-section" aria-labelledby={`${ids.external}t`}>
        <h2 id={`${ids.external}t`} className="groups-section__title">
          {m.access.typeTitle}
        </h2>
        <p className="groups-section__lede">{m.access.typeLede}</p>
        <FlowChips
          label={m.access.typeTitle}
          isLabelHidden
          value={type}
          onChange={(next) => {
            if (next === 'custom') setCustom(true);
            else change(presetOf(next as AccessPreset, isSecurity));
          }}
        >
          {accessTypes.map((one) => (
            <FlowChip key={one} value={one}>
              {m.type[one]}
            </FlowChip>
          ))}
        </FlowChips>
        <AccessTypeLine type={type} organisation={organisation} />
      </section>
      <section className="groups-section" aria-labelledby={`${ids.byOwners}t`}>
        <h2 id={`${ids.byOwners}t`} className="groups-section__title">
          {m.access.gridTitle}
        </h2>
        <p className="groups-section__lede">{m.access.gridLede}</p>
        <AccessGrid bundle={bundle} organisation={organisation} isSecurity={isSecurity} onChange={change} />
      </section>
      <section className="groups-section">
        <h2 className="groups-section__title">{m.access.joinTitle}</h2>
        <ChoiceGroup label={m.access.joinTitle} value={bundle.joinPolicy} onChange={(joinPolicy) => change({ ...bundle, joinPolicy })}>
          {joinPolicies.map((policy) => {
            const [label, detail] = m.access.join(policy, organisation);
            return (
              <Choice key={policy} value={policy} detail={detail}>
                {label}
              </Choice>
            );
          })}
        </ChoiceGroup>
      </section>
      <section className="groups-section" aria-labelledby={`${ids.locked}t`}>
        <h2 id={`${ids.locked}t`} className="groups-section__title">
          {m.access.externalTitle}
        </h2>
        <div className="groups-switch">
          <span className="groups-switch__text">
            <span id={ids.external} className="groups-switch__label">
              {m.access.allowExternal}
            </span>
            <span className="groups-switch__detail">{isSecurity ? m.access.securityLocked : m.access.allowExternalDetail}</span>
          </span>
          <FlowSwitch label={m.access.allowExternal} isSelected={external} isDisabled={isSecurity} onChange={(on) => change({ ...bundle, allowExternalMembers: on, allowUserInviteExternal: on ? bundle.allowUserInviteExternal : false })} />
        </div>
        <div className="groups-switch" data-nested>
          <span className="groups-switch__text">
            <span className="groups-switch__label">{m.access.ownersAdd}</span>
            <span className="groups-switch__detail">{m.access.ownersAddDetail}</span>
          </span>
          <FlowSwitch label={m.access.ownersAdd} isSelected={external && bundle.allowUserInviteExternal} isDisabled={!external} onChange={(on) => change({ ...bundle, allowUserInviteExternal: on })} />
        </div>
      </section>
    </div>
  );
}

/** The settings in five sentences, as the boards' "In plain words" says them. */
export function plainWords(bundle: AccessBundle, organisation: string, isSecurity: boolean) {
  const reach = (permission: Parameters<typeof widest>[1]) => m.summary.audience(widest(bundle.accessSettings, permission), organisation);
  return [
    m.summary.post(widest(bundle.accessSettings, 'post'), organisation),
    m.summary.view(reach('viewConversations')),
    m.summary.list(reach('viewMembers')),
    m.summary.join(bundle.joinPolicy, organisation),
    m.summary.external(bundle.allowExternalMembers, isSecurity, organisation),
  ];
}

/** A short list of sentences, each led by a tick. */
export function Ticks({ items, label }: { items: readonly string[]; label?: string }) {
  return (
    <ul className="groups-ticks" aria-label={label}>
      {items.map((item) => (
        <li key={item}>
          <FlowIcon name="check" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export const bundleOf = (group: AccessBundle): AccessBundle => ({ accessSettings: group.accessSettings, joinPolicy: group.joinPolicy, allowExternalMembers: group.allowExternalMembers, allowUserInviteExternal: group.allowUserInviteExternal });
