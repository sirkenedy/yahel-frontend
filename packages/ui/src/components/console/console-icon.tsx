import { FlowIcon } from '../flow/flow-icon';
import type { FlowIconName } from '../flow/flow-icon';

/** Icons only the console draws. They live here, not in FlowIcon, so the sign-in flows' bundle doesn't carry them. */
const consoleOutlines = {
  calendar: 'M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4',
  database: 'M5 6c0-1.4 3.1-2.5 7-2.5s7 1.1 7 2.5-3.1 2.5-7 2.5S5 7.4 5 6zM5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5',
  at: 'M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM15.5 12v1.3a2.4 2.4 0 0 0 4.8 0V12a8.3 8.3 0 1 0-3.3 6.6',
  megaphone: 'M4.5 10v4h3l6 4V6l-6 4zM17 9.5c.9.7 1.4 1.6 1.4 2.5s-.5 1.8-1.4 2.5M7.5 14l1 5h2.5',
  sliders: 'M5 7.5h8M17 7.5h2M5 16.5h2M11 16.5h8M15 5v5M9 14v5',
  'home-outline': 'M4 11 12 4.5l8 6.5v8.5a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z',
  envelope: 'M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM3.5 7.5 12 13l8.5-5.5',
  sparkle: 'M12 4v4M12 16v4M4 12h4M16 12h4M6.5 6.5l2 2M15.5 15.5l2 2M6.5 17.5l2-2M15.5 8.5l2-2',
  package: 'M12 3.5l7.5 4v9l-7.5 4-7.5-4v-9zM4.5 7.5l7.5 4 7.5-4M12 11.5v9',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  share: 'M8.5 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21.5 5.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21.5 18.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM8 10.5l7.6-3.6M8 13.5l7.6 3.6',
  'person-edit': 'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 20.5c0-3.6 3-6.3 7-6.3 1.2 0 2.3.2 3.3.7M14.5 21l.8-3.2 4.6-4.6 2.4 2.4-4.6 4.6z',
  tiles: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  undo: 'M9 7L4.5 11.5 9 16M5 11.5h9a5.5 5.5 0 0 1 0 11h-2',
  archive: 'M4 5h16v4H4zM5.5 9v10h13V9M10 13h4',
  'undo-back': 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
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
