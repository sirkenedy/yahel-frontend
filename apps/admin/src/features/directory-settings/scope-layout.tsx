import { ConsoleSheet, ConsoleSwitcher, useCompactConsole } from '@yahel/ui';
import type { ReactNode } from 'react';
import { directorySettingsMessages } from './messages';

const m = directorySettingsMessages.appliesTo;

/**
 * The per-unit pages' two columns: "Applies to" on the left and the card on the right. Below 900 wide the panel is the
 * console's switcher ("Lagos office · Unit · Change"), kept at the top over the console's bar as the page scrolls, that
 * opens it as a bottom sheet; picking closes the sheet.
 */
export function ScopeLayout({ panel, current, kind, leading, isSheetOpen, onSheetOpenChange, children }: { panel: ReactNode; current: string; kind: string; leading?: ReactNode; isSheetOpen: boolean; onSheetOpenChange: (isOpen: boolean) => void; children: ReactNode }) {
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
        {compact ? <ConsoleSwitcher label={m.label} name={current} leading={leading} extra={<span className="ds-kind">{kind}</span>} more={m.change} isOpen={isSheetOpen} onOpen={() => onSheetOpenChange(true)} /> : null}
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
