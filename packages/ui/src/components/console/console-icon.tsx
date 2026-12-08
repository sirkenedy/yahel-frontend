import { FlowIcon } from '../flow/flow-icon';
import type { FlowIconName } from '../flow/flow-icon';

/** Icons only the console draws. They live here, not in FlowIcon, so the sign-in flows' bundle doesn't carry them. */
const consoleOutlines = {
  calendar: 'M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4',
} as const;

type ConsoleOnlyIconName = keyof typeof consoleOutlines;

export type ConsoleIconName = FlowIconName | ConsoleOnlyIconName;

const isConsoleOnly = (name: ConsoleIconName): name is ConsoleOnlyIconName => name in consoleOutlines;

export interface ConsoleIconProps {
  name: ConsoleIconName;
}

/** A decorative line icon, as FlowIcon draws it, from FlowIcon's set or the console's own. */
export function ConsoleIcon({ name }: ConsoleIconProps) {
  if (!isConsoleOnly(name)) return <FlowIcon name={name} />;
  return (
    <svg className="ws-flow-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={consoleOutlines[name]} />
    </svg>
  );
}
