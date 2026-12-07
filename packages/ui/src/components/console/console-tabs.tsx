import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import type { ReactNode } from 'react';

export interface ConsoleTab {
  id: string;
  label: string;
  /** A count that needs a look, such as failed sign-ins. */
  badge?: string;
  /** How many things the tab holds, drawn plain after its name: "Buildings 30". */
  count?: string;
  content: ReactNode;
}

export interface ConsoleTabsProps {
  label: string;
  tabs: readonly ConsoleTab[];
  selected: string;
  onChange: (id: string) => void;
}

/** Parts of one record shown one at a time, underlined like the boards' tabs. Arrow keys move between tabs. */
export function ConsoleTabs({ label, tabs, selected, onChange }: ConsoleTabsProps) {
  return (
    <Tabs selectedKey={selected} onSelectionChange={(key) => onChange(String(key))} className="ws-console-tabs">
      <TabList aria-label={label} className="ws-console-tabs__list">
        {tabs.map((tab) => (
          <Tab key={tab.id} id={tab.id} className="ws-console-tabs__tab">
            {tab.label}
            {tab.count ? <>{' '}<span className="ws-console-tabs__count">{tab.count}</span></> : null}
            {tab.badge ? <span className="ws-console-tabs__badge">{tab.badge}</span> : null}
          </Tab>
        ))}
      </TabList>
      {tabs.map((tab) => (
        <TabPanel key={tab.id} id={tab.id} className="ws-console-tabs__panel">
          {tab.content}
        </TabPanel>
      ))}
    </Tabs>
  );
}
