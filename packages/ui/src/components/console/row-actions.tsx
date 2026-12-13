import { useId } from 'react';
import { Button, Link } from 'react-aria-components';
import { ConsoleMenu } from './console-controls';
import type { ConsoleMenuItem } from './console-controls';
import { ConsoleIcon } from './console-icon';
import type { ConsoleIconName } from './console-icon';

export interface RowQuickAction {
  id: string;
  /** Names the icon button: "Resend invitation to Chidi Eze". */
  label: string;
  icon: ConsoleIconName;
  /** A link, such as a `mailto:`, in place of a button. */
  href?: string;
  isDisabled?: boolean;
  /** Why it is off, when it is: the icon's description, and the line under its menu item. */
  reason?: string | null;
}

export interface RowActionsProps {
  /**
   * Shown on hover or focus where there is a pointer that hovers, beside ⋮; on touch screens and below 900 px only ⋮
   * shows. They also lead ⋮'s menu, as the boards draw it, named by `menuLabel`; a link's item is chosen with its id.
   */
  quick?: readonly (RowQuickAction & { menuLabel?: string })[];
  /** Names ⋮: "More actions for Chidi Eze". */
  menuLabel: string;
  items: readonly ConsoleMenuItem[];
  onAction: (id: string) => void;
}

/** A list row's actions, as Groups, Users and Guests draw them: a few quick icons on hover, and ⋮ with every action (a sheet on phones). */
export function RowActions({ quick = [], menuLabel, items, onAction }: RowActionsProps) {
  const id = useId();
  return (
    <span className="ws-console-rowactions">
      {quick.length ? (
        <span className="ws-console-rowactions__quick">
          {quick.map((one) =>
            one.href && !one.isDisabled ? (
              <Link key={one.id} className="ws-console-iconbutton ws-console-rowactions__icon" href={one.href} aria-label={one.label}>
                <ConsoleIcon name={one.icon} />
              </Link>
            ) : (
              <span key={one.id} className="ws-console-rowactions__slot">
                <Button className="ws-console-iconbutton ws-console-rowactions__icon" aria-label={one.label} aria-describedby={one.isDisabled && one.reason ? `${id}-${one.id}` : undefined} isDisabled={one.isDisabled} onPress={() => onAction(one.id)}>
                  <ConsoleIcon name={one.icon} />
                </Button>
                {one.isDisabled && one.reason ? (
                  <span id={`${id}-${one.id}`} className="ws-console-hidden">
                    {one.reason}
                  </span>
                ) : null}
              </span>
            ),
          )}
        </span>
      ) : null}
      <ConsoleMenu look="row" label={menuLabel} items={[...quick.map((one) => ({ id: one.id, label: one.menuLabel ?? one.label, icon: one.icon, isDisabled: one.isDisabled, detail: one.isDisabled && one.reason ? one.reason : undefined })), ...items]} onAction={onAction} sheet />
    </span>
  );
}
