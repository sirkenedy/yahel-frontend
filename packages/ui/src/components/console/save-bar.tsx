import { Button } from 'react-aria-components';
import { useEffect, useRef } from 'react';

export interface SaveBarProps {
  /** Names the bar for assistive technology: "Unsaved changes". */
  label: string;
  /** What waits to be saved: "1 unsaved change · Lagos office will get its own setting". */
  status: string;
  isSaving: boolean;
  /** Said while saving: "Saving…". */
  savingLabel: string;
  discardLabel: string;
  /** The save button's words: "Save", or "Save for Lagos office". */
  saveLabel: string;
  onDiscard: () => void;
  onSave: () => void;
}

/**
 * The bar that floats at the bottom of a settings page once there is something to save: what is unsaved, Discard and
 * Save. While saving it shows a spinner and "Saving…" in place of the buttons, and pressing again does nothing.
 */
export function SaveBar({ label, status, isSaving, savingLabel, discardLabel, saveLabel, onDiscard, onSave }: SaveBarProps) {
  const bar = useRef<HTMLDivElement>(null);
  // The buttons go while saving: keep focus on the bar rather than dropping it to the page.
  useEffect(() => {
    if (isSaving && bar.current?.contains(document.activeElement)) bar.current.focus();
  }, [isSaving]);
  return (
    <div ref={bar} className="ws-console-savebar" role="region" aria-label={label} aria-busy={isSaving} tabIndex={-1}>
      <span className="ws-console-savebar__status">
        {isSaving ? (
          <>
            <span className="ws-console-savebar__spin" aria-hidden="true" />
            <span role="status">{savingLabel}</span>
          </>
        ) : (
          <>
            <span className="ws-console-savebar__pulse" aria-hidden="true" />
            <span>{status}</span>
          </>
        )}
      </span>
      {isSaving ? null : (
        <span className="ws-console-savebar__actions">
          <Button className="ws-console-savebar__button" data-look="ghost" onPress={onDiscard}>
            {discardLabel}
          </Button>
          <Button className="ws-console-savebar__button" data-look="primary" onPress={onSave}>
            {saveLabel}
          </Button>
        </span>
      )}
    </div>
  );
}
