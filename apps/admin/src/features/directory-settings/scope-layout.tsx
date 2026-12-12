import { ConsoleSheet, FlowIcon, useCompactConsole } from '@yahel/ui';
import type { ReactNode } from 'react';
import { directorySettingsMessages } from './messages';

const m = directorySettingsMessages.appliesTo;

/**
 * The per-unit pages' two columns: "Applies to" on the left and the card on the right. Below 900 wide the panel is a
 * button ("Lagos office · Unit · Change") that opens it as a bottom sheet; picking closes the sheet.
 */
export function ScopeLayout({ panel, current, kind, isSheetOpen, onSheetOpenChange, children }: { panel: ReactNode; current: string; kind: string; isSheetOpen: boolean; onSheetOpenChange: (isOpen: boolean) => void; children: ReactNode }) {
  const compact = useCompactConsole();
  return (
    <div className="ds-grid">
      {compact ? null : (
        <aside className="ds-card ds-scope" aria-label={m.label}>
          <span className="ds-label ds-scope__label" aria-hidden="true">
            {m.label}
          </span>
          {panel}
        </aside>
      )}
      <div className="ds-main">
        {compact ? (
          <div className="ds-mini-wrap">
            <button type="button" className="ds-mini" aria-haspopup="dialog" aria-expanded={isSheetOpen} onClick={() => onSheetOpenChange(true)}>
              <span className="ws-console-hidden">{m.label}: </span>
              <span className="ds-mini__value">
                <span className="ds-mini__name">{current}</span> <span className="ds-kind">{kind}</span>
              </span>{' '}
              <span className="ds-mini__change">{m.change}</span>
              <FlowIcon name="chevron-down" />
            </button>
          </div>
        ) : null}
        {children}
      </div>
      {compact ? (
        <ConsoleSheet isOpen={isSheetOpen} onOpenChange={onSheetOpenChange} title={m.label} closeLabel={directorySettingsMessages.close}>
          <div className="ds-sheet">{panel}</div>
        </ConsoleSheet>
      ) : null}
    </div>
  );
}
