import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdminMark } from './admin-mark';
import { ConsoleNav, pathTo } from './console-nav';
import type { ConsoleNavItem } from './console-nav';
import { ConsoleCard, ConsoleColumns, ConsolePage, ConsolePlaceholder, StatusTag } from './console-page';
import { HeaderSearch } from '../header-search';
import { ConsoleShell } from './console-shell';
import { SetupRail } from './setup';
import { DataTable } from './data-table';
import { ConsoleDialog } from './console-dialog';
import { ConsolePanel } from './console-panel';
import { ConsoleSheet } from './console-sheet';
import { BulkBar, BulkButton, ConsoleMenu, FilterChip, QuickAction, SearchField, SelectBox, UnitTree } from './console-controls';

const items: ConsoleNavItem[] = [
  { id: 'home', label: 'Home', icon: 'home', href: '/home' },
  {
    id: 'directory',
    label: 'Directory',
    icon: 'people',
    children: [
      { id: 'users', label: 'Users', href: '/users' },
      { id: 'groups', label: 'Groups', href: '/groups' },
    ],
  },
  { id: 'security', label: 'Security', icon: 'shield', children: [{ id: 'auth', label: 'Authentication', children: [{ id: 'sso', label: 'Single sign-on', href: '/sso' }] }] },
];

describe('AdminMark', () => {
  it('reads as one name and shows where the person is', () => {
    render(<AdminMark label="Yahel Admin" word="yahel" product="admin" context="Domain setup" />);
    expect(screen.getByRole('img', { name: 'Yahel Admin' })).toBeInTheDocument();
    expect(screen.getByText('Domain setup')).toBeInTheDocument();
  });
});

describe('ConsoleNav', () => {
  it('opens the groups that hold the current page and marks it', () => {
    render(<ConsoleNav label="Admin console" heading="Northwind Studio" items={items} currentId="users" />);
    const nav = screen.getByRole('navigation', { name: 'Admin console' });
    expect(within(nav).getByRole('button', { name: 'Directory' })).toHaveAttribute('aria-expanded', 'true');
    expect(within(nav).getByRole('link', { name: 'Users' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('button', { name: 'Security' })).toHaveAttribute('aria-expanded', 'false');
    expect(within(nav).queryByRole('link', { name: 'Single sign-on' })).not.toBeInTheDocument();
  });

  it('opens and closes a group a level at a time', async () => {
    render(<ConsoleNav label="Admin console" items={items} currentId="home" />);
    await userEvent.click(screen.getByRole('button', { name: 'Security' }));
    await userEvent.click(screen.getByRole('button', { name: 'Authentication' }));
    expect(screen.getByRole('link', { name: 'Single sign-on' })).toHaveAttribute('href', '/sso');
    await userEvent.click(screen.getByRole('button', { name: 'Security' }));
    expect(screen.queryByRole('button', { name: 'Authentication' })).not.toBeInTheDocument();
  });

  it('widens itself before opening a group pressed while narrowed', async () => {
    const onExpand = vi.fn();
    render(<ConsoleNav label="Admin console" items={items} currentId="home" collapsed onExpand={onExpand} />);
    await userEvent.click(screen.getByRole('button', { name: 'Directory' }));
    expect(onExpand).toHaveBeenCalledOnce();
  });

  it('finds the trail to a page', () => {
    expect(pathTo(items, 'sso').map((item) => item.id)).toEqual(['security', 'auth', 'sso']);
    expect(pathTo(items, 'missing')).toEqual([]);
  });
});

describe('HeaderSearch', () => {
  const pages = [
    { id: 'users', label: 'Users', detail: 'Directory › Users' },
    { id: 'sso', label: 'Single sign-on', detail: 'Security › Authentication › Single sign-on', keywords: 'saml' },
  ];

  it('jumps to what is picked', async () => {
    const onSelect = vi.fn();
    render(<HeaderSearch label="Search the Admin console" placeholder="Search people, settings and help" emptyLabel="Nothing matches" items={pages} onSelect={onSelect} />);
    await userEvent.type(screen.getByRole('combobox', { name: 'Search the Admin console' }), 'saml');
    await userEvent.click(await screen.findByRole('option', { name: /Single sign-on/ }));
    expect(onSelect).toHaveBeenCalledWith('sso');
  });

  it('says when nothing matches', async () => {
    render(<HeaderSearch label="Search" placeholder="Search" emptyLabel="Nothing matches" items={pages} onSelect={vi.fn()} />);
    await userEvent.type(screen.getByRole('combobox', { name: 'Search' }), 'billing');
    expect(await screen.findByText('Nothing matches')).toBeInTheDocument();
  });

  it('goes to the first match on Enter when none is highlighted, and to the highlighted one otherwise', async () => {
    const onSelect = vi.fn();
    render(<HeaderSearch label="Search" placeholder="Search" emptyLabel="Nothing matches" items={pages} onSelect={onSelect} />);
    const input = screen.getByRole('combobox', { name: 'Search' });
    await userEvent.type(input, 's{Enter}');
    expect(onSelect).toHaveBeenLastCalledWith('users');
    await userEvent.type(input, 's{ArrowDown}{ArrowDown}{Enter}');
    expect(onSelect).toHaveBeenLastCalledWith('sso');
    await userEvent.type(input, 's{ArrowUp}{Enter}');
    expect(onSelect).toHaveBeenLastCalledWith('sso');
  });

  it('lets go of the highlighted option when the list changes, so it never points at one that has gone', async () => {
    const one = [pages[1]!];
    const { rerender } = render(<HeaderSearch label="Search" placeholder="Search" emptyLabel="Nothing matches" items={one} onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: 'Search' });
    await userEvent.type(input, 's{ArrowDown}');
    expect(input).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: /Single sign-on/ }).id);
    rerender(<HeaderSearch label="Search" placeholder="Search" emptyLabel="Nothing matches" items={pages} onSelect={vi.fn()} />);
    expect(input).not.toHaveAttribute('aria-activedescendant');
    expect(screen.getAllByRole('option').every((option) => option.getAttribute('aria-selected') === 'false')).toBe(true);
  });
});

const labels = { skip: 'Skip to content', showMenu: 'Show menu', hideMenu: 'Hide menu', closeMenu: 'Close menu', menu: 'Menu' };

describe('ConsoleShell', () => {
  it('opens the menu as a drawer on a narrow screen and closes it from its own header', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: true, media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    try {
      render(
        <ConsoleShell labels={labels} header={{ homeHref: "/", label: "Yahel Admin", product: "admin", help: null, menu: null }} brand="Brand" nav={({ collapsed, id }) => <ConsoleNav id={id} label="Admin console" items={items} currentId="home" collapsed={collapsed} />}>
          Page
        </ConsoleShell>,
      );
      expect(screen.getByRole('button', { name: 'Close menu', hidden: true }).closest('[inert]')).not.toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Show menu' }));
      await userEvent.click(screen.getByRole('button', { name: 'Close menu' }));
      expect(screen.getByRole('button', { name: 'Show menu' })).toHaveFocus();
      expect(screen.getByRole('button', { name: 'Show menu' })).toHaveAttribute('aria-expanded', 'false');
    } finally {
      window.matchMedia = original;
    }
  });

  it('narrows and widens the side menu from the menu button', async () => {
    render(
      <ConsoleShell labels={labels} header={{ homeHref: "/", label: "Yahel Admin", product: "admin", help: null, menu: null }} brand="Brand" nav={({ collapsed, id }) => <ConsoleNav id={id} label="Admin console" items={items} currentId="home" collapsed={collapsed} />}>
        Page
      </ConsoleShell>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Hide menu' }));
    expect(screen.getByRole('navigation', { name: 'Admin console' })).toHaveAttribute('data-collapsed');
    await userEvent.click(screen.getByRole('button', { name: 'Show menu' }));
    expect(screen.getByRole('navigation', { name: 'Admin console' })).not.toHaveAttribute('data-collapsed');
    expect(screen.getByRole('main')).toHaveTextContent('Page');
  });
});

describe('ConsolePage and its parts', () => {
  it('names the page, where it is, and what comes later', () => {
    render(
      <ConsolePage crumbs={[{ label: 'Security' }, { label: 'Alert center' }]} crumbsLabel="Breadcrumb" title="Alert center" lede="Warnings that need a look.">
        <ConsolePlaceholder title="Coming in a later version" planned={['Audit log']} plannedLabel="Planned">
          Its screens come later.
        </ConsolePlaceholder>
        <StatusTag tone="success">Active</StatusTag>
      </ConsolePage>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Alert center' })).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByText('Alert center')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Planned: Audit log')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
  });
});

describe('SetupRail', () => {
  it('says which steps are done and which is current, not by colour alone', () => {
    render(
      <SetupRail
        label="Setup steps"
        doneLabel="done"
        nowLabel="current step"
        steps={[
          { label: 'Verify domain', state: 'done' },
          { label: 'Switch on mail', state: 'now' },
          { label: 'Protect mail', state: 'next' },
        ]}
      />,
    );
    const items = within(screen.getByRole('list', { name: 'Setup steps' })).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Verify domain, done');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[2]).toHaveTextContent('Protect mail');
    expect(items[2]).not.toHaveAttribute('aria-current');
  });
});

describe('DataTable', () => {
  const rows = [
    { id: 'a', name: 'Amara', role: 'Admin' },
    { id: 'b', name: 'Tunde', role: 'User' },
  ];
  const columns = [
    { id: 'name', header: 'Name', cell: (row: (typeof rows)[number]) => row.name },
    { id: 'role', header: 'Role', cell: (row: (typeof rows)[number]) => row.role, secondary: true },
  ];

  it('names each row with a link to its page', () => {
    render(<DataTable label="Users" columns={columns} rows={rows} rowKey={(row) => row.id} rowHref={(row) => `/users/${row.id}`} />);
    const table = screen.getByRole('table', { name: 'Users' });
    expect(within(table).getByRole('columnheader', { name: 'Role' })).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Tunde' })).toHaveAttribute('href', '/users/b');
    expect(within(table).getByRole('rowheader', { name: 'Amara' })).toBeInTheDocument();
  });

  it('shows what it is given when there are no rows', () => {
    render(<DataTable label="Users" columns={columns} rows={[]} rowKey={(row) => row.id} rowHref={() => '/'} empty="No one yet" />);
    expect(screen.getByText('No one yet')).toBeInTheDocument();
  });

  it('shares out a wide-only column’s space on a tablet, as the boards’ grid does', () => {
    const shared = [
      { id: 'role', header: 'Role', cell: (row: (typeof rows)[number]) => row.role, width: '18.6%' },
      { id: 'twoStep', header: '2-step', cell: () => 'On', width: '7%', wideOnly: true },
    ];
    render(<DataTable label="Users" columns={shared} rows={rows} rowKey={(row) => row.id} rowHref={() => '/'} />);
    const role = screen.getByRole('columnheader', { name: 'Role' });
    expect(role.style.getPropertyValue('--col-wide')).toBe('18.6%');
    expect(role.style.getPropertyValue('--col-tablet')).toBe('20.00%');
  });
});

describe('ConsoleDialog', () => {
  it('asks the question, states the consequence and closes with Escape', async () => {
    const onOpenChange = vi.fn();
    render(
      <ConsoleDialog isOpen onOpenChange={onOpenChange} title="Delete Tunde Bakare?" actions={<button type="button">Cancel</button>}>
        They lose access straight away.
      </ConsoleDialog>,
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Tunde Bakare?' });
    expect(dialog).toHaveTextContent('They lose access straight away.');
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('DataTable selection', () => {
  const rows = [
    { id: 'a', name: 'Amara' },
    { id: 'b', name: 'Tunde' },
  ];
  const columns = [{ id: 'name', header: 'Name', cell: (row: (typeof rows)[number]) => row.name }];

  it('ticks one row, then everyone shown, from the header box', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <DataTable label="Users" columns={columns} rows={rows} rowKey={(row) => row.id} rowHref={() => '/'} selection={{ selected: new Set(), onChange, allLabel: 'Select everyone shown', rowLabel: (row) => `Select ${row.name}` }} />,
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Tunde' }));
    expect(onChange).toHaveBeenLastCalledWith(new Set(['b']));
    rerender(<DataTable label="Users" columns={columns} rows={rows} rowKey={(row) => row.id} rowHref={() => '/'} selection={{ selected: new Set(['b']), onChange, allLabel: 'Select everyone shown', rowLabel: (row) => `Select ${row.name}` }} />);
    const all = screen.getByRole('checkbox', { name: 'Select everyone shown' }) as HTMLInputElement;
    expect(all.indeterminate).toBe(true);
    await userEvent.click(all);
    expect(onChange).toHaveBeenLastCalledWith(new Set(['b', 'a']));
  });
});

describe('UnitTree', () => {
  const units = [
    { id: 'root', name: 'Northwind', parentId: null, count: 6 },
    { id: 'lagos', name: 'Lagos office', parentId: 'root', count: 4 },
    { id: 'design', name: 'Design team', parentId: 'lagos', count: 2 },
  ];

  it('picks one unit, or several, and folds a unit away', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<UnitTree label="Units" units={units} mode="one" selected={['root']} onChange={onChange} toggleLabel={(name, open) => `${open ? 'Collapse' : 'Expand'} ${name}`} />);
    await userEvent.click(screen.getByRole('radio', { name: /Lagos office/ }));
    expect(onChange).toHaveBeenLastCalledWith(['lagos']);
    rerender(<UnitTree label="Units" units={units} mode="several" selected={['lagos']} onChange={onChange} toggleLabel={(name, open) => `${open ? 'Collapse' : 'Expand'} ${name}`} />);
    await userEvent.click(screen.getByRole('checkbox', { name: /Design team/ }));
    expect(onChange).toHaveBeenLastCalledWith(['lagos', 'design']);
    await userEvent.click(screen.getByRole('button', { name: 'Collapse Lagos office' }));
    expect(screen.queryByRole('checkbox', { name: /Design team/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand Lagos office' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('draws a unit with an address as a link with no mark, in either mode, and never picks it', async () => {
    const onChange = vi.fn();
    const linked = [...units, { id: 'guests', name: 'Guests', parentId: 'root', href: '/guests' }];
    const toggleLabel = (name: string, open: boolean) => `${open ? 'Collapse' : 'Expand'} ${name}`;
    const { rerender } = render(<UnitTree label="Units" units={linked} mode="one" selected={['root']} onChange={onChange} toggleLabel={toggleLabel} />);
    expect(screen.queryByRole('radio', { name: /Guests/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Guests' })).toHaveAttribute('href', '/guests');
    rerender(<UnitTree label="Units" units={linked} mode="several" selected={['root']} onChange={onChange} toggleLabel={toggleLabel} />);
    expect(screen.queryByRole('checkbox', { name: /Guests/ })).not.toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Guests' });
    link.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(link);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('folded from the start, shows only the top level’s units, opens the way down to a picked unit, and opens a unit on request', async () => {
    const deep = [...units, { id: 'uiux', name: 'UI/UX team', parentId: 'design', count: 1 }, { id: 'abuja', name: 'Abuja office', parentId: 'root' }, { id: 'policy', name: 'Policy', parentId: 'abuja' }];
    const toggleLabel = (name: string, open: boolean) => `${open ? 'Collapse' : 'Expand'} ${name}`;
    const { rerender } = render(<UnitTree label="Units" units={deep} mode="one" selected={[]} onChange={vi.fn()} toggleLabel={toggleLabel} startFolded />);
    expect(screen.getByRole('radio', { name: /Lagos office/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Abuja office/ })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Design team/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Policy/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand Lagos office' })).toHaveAttribute('aria-expanded', 'false');

    rerender(<UnitTree label="Units" units={deep} mode="one" selected={['uiux']} onChange={vi.fn()} toggleLabel={toggleLabel} startFolded />);
    expect(screen.getByRole('radio', { name: /UI\/UX team/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByRole('radio', { name: /Policy/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Expand Abuja office' }));
    expect(screen.getByRole('radio', { name: /Policy/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Collapse Lagos office' }));
    expect(screen.queryByRole('radio', { name: /Design team/ })).not.toBeInTheDocument();
  });

  it('folded from the start, a unit opened by hand stays open when a unit inside it is picked, and a picked unit’s folded parents open again', async () => {
    const deep = [...units, { id: 'uiux', name: 'UI/UX team', parentId: 'design' }];
    const toggleLabel = (name: string, open: boolean) => `${open ? 'Collapse' : 'Expand'} ${name}`;
    const tree = (selected: string[]) => <UnitTree label="Units" units={deep} mode="one" selected={selected} onChange={vi.fn()} toggleLabel={toggleLabel} startFolded />;
    const { rerender } = render(tree(['root']));
    await userEvent.click(screen.getByRole('button', { name: 'Expand Lagos office' }));
    rerender(tree(['design']));
    expect(screen.getByRole('button', { name: 'Collapse Lagos office' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('radio', { name: /Design team/ })).toHaveAttribute('aria-checked', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Collapse Lagos office' }));
    expect(screen.queryByRole('radio', { name: /Design team/ })).not.toBeInTheDocument();
    rerender(tree(['uiux']));
    expect(screen.getByRole('radio', { name: /UI\/UX team/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', { name: 'Collapse Lagos office' })).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('Selection bar, filter chips and menus', () => {
  it('acts on the selection and clears it', async () => {
    const onClear = vi.fn();
    const onRemove = vi.fn();
    const onAction = vi.fn();
    render(
      <>
        <BulkBar label="Actions for the selected people" count="2 people selected" clearLabel="Clear selection" onClear={onClear}>
          <ConsoleMenu look="bulk" label="Move to unit" items={[{ id: 'lagos', label: 'Lagos office' }, { id: 'x', label: 'Elsewhere', isDisabled: true }]} onAction={onAction} />
        </BulkBar>
        <FilterChip removeLabel="stop filtering" onRemove={onRemove}>
          Lagos office
        </FilterChip>
      </>,
    );
    expect(screen.getByRole('toolbar', { name: 'Actions for the selected people' })).toHaveTextContent('2 people selected');
    await userEvent.click(screen.getByRole('button', { name: 'Move to unit' }));
    expect(screen.getByRole('menuitem', { name: 'Elsewhere' })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Lagos office' }));
    expect(onAction).toHaveBeenCalledWith('lagos');
    await userEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(onClear).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Lagos office, stop filtering' }));
    expect(onRemove).toHaveBeenCalled();
  });
});

describe('SelectBox', () => {
  it('ticks, shows a part selection, and marks focus from the keyboard only', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <>
        <button type="button">Before</button>
        <SelectBox label="Select Kofi Mensah" isSelected={false} onChange={onChange} />
      </>,
    );
    const box = screen.getByRole('checkbox', { name: 'Select Kofi Mensah' });
    const frame = box.closest('.ws-console-select');

    await userEvent.click(box);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(box).toHaveFocus();
    expect(frame).not.toHaveAttribute('data-focus-visible');

    await userEvent.tab({ shift: true });
    await userEvent.tab();
    expect(box).toHaveFocus();
    expect(frame).toHaveAttribute('data-focus-visible');

    rerender(
      <>
        <button type="button">Before</button>
        <SelectBox label="Select Kofi Mensah" isSelected={false} isIndeterminate onChange={onChange} />
      </>,
    );
    expect(box).toBePartiallyChecked();
    expect(frame).toHaveAttribute('data-indeterminate');
  });
});

describe('ConsoleSheet', () => {
  it('is a dialog named by its title, with a decorative handle, closed by its close button or Escape', async () => {
    const onOpenChange = vi.fn();
    render(
      <ConsoleSheet isOpen onOpenChange={onOpenChange} title="What do you want to add?" closeLabel="Close">
        <button type="button">A building</button>
      </ConsoleSheet>,
    );
    const sheet = screen.getByRole('dialog', { name: 'What do you want to add?' });
    expect(sheet.querySelector('.ws-console-sheet__grab')).toHaveAttribute('aria-hidden', 'true');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    onOpenChange.mockClear();
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });
});

describe('ConsolePanel', () => {
  it('names what it changes and closes from its close button', async () => {
    const onOpenChange = vi.fn();
    render(
      <ConsolePanel isOpen onOpenChange={onOpenChange} title="Edit Kofi's details" lede="Name and profile." closeLabel="Close" actions={<button type="button">Save</button>}>
        Fields
      </ConsolePanel>,
    );
    const panel = screen.getByRole('dialog', { name: "Edit Kofi's details" });
    expect(panel).toHaveTextContent('Name and profile.');
    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('marks console-sized actions only when asked', () => {
    const { rerender } = render(
      <ConsolePanel isOpen onOpenChange={() => undefined} title="People in Design team" closeLabel="Close" actions={<button type="button">Done</button>}>
        People
      </ConsolePanel>,
    );
    const footer = () => screen.getByRole('button', { name: 'Done' }).parentElement;
    expect(footer()).not.toHaveAttribute('data-size');
    rerender(
      <ConsolePanel isOpen onOpenChange={() => undefined} title="People in Design team" closeLabel="Close" actions={<button type="button">Done</button>} actionSize="console">
        People
      </ConsolePanel>,
    );
    expect(footer()).toHaveAttribute('data-size', 'console');
  });
});

describe('SearchField and sorting', () => {
  it('names the search field for assistive technology and reports what is typed', async () => {
    const onChange = vi.fn();
    render(<SearchField label="Search people" placeholder="Search by name or email" value="" onChange={onChange} />);
    const box = screen.getByRole('searchbox', { name: 'Search people' });
    expect(box).toHaveAttribute('placeholder', 'Search by name or email');
    await userEvent.type(box, 'k');
    expect(onChange).toHaveBeenCalledWith('k');
  });

  it('sorts from the column header and says which way', async () => {
    const onChange = vi.fn();
    render(
      <DataTable label="Users" columns={[{ id: 'name', header: 'Name', sortable: true, cell: (row: { id: string }) => row.id }]} rows={[{ id: 'a' }]} rowKey={(row) => row.id} rowHref={() => '/'} sort={{ columnId: 'name', direction: 'ascending', onChange }} />,
    );
    const header = screen.getByRole('columnheader', { name: 'Name' });
    expect(header).toHaveAttribute('aria-sort', 'ascending');
    await userEvent.click(within(header).getByRole('button', { name: 'Name' }));
    expect(onChange).toHaveBeenCalledWith({ columnId: 'name', direction: 'descending' });
  });
});

describe('Cards and quick actions as the boards draw them', () => {
  it('puts the cards in two fixed columns, the first column first, and a subtitle under a card title', () => {
    render(
      <ConsoleColumns
        start={
          <ConsoleCard title="Addresses" subtitle="1 primary and 1 alias">
            <p>a</p>
          </ConsoleCard>
        }
        end={
          <ConsoleCard title="Storage">
            <p>b</p>
          </ConsoleCard>
        }
      />,
    );
    const [first, second] = screen.getAllByRole('region');
    expect(first).toHaveAccessibleName('Addresses');
    expect(first).toHaveTextContent('1 primary and 1 alias');
    expect(second).toHaveAccessibleName('Storage');
    expect(first!.parentElement).toHaveClass('ws-console-columns__column');
    expect(first!.parentElement).not.toBe(second!.parentElement);
  });

  it('keeps an off quick action or bulk button drawn as designed, with its reason as its description', () => {
    render(
      <>
        <QuickAction icon="key" isDisabled reason="Not available yet.">
          Reset password
        </QuickAction>
        <BulkButton isDisabled reason="Untick yourself.">
          Delete
        </BulkButton>
      </>,
    );
    const reset = screen.getByRole('button', { name: 'Reset password' });
    expect(reset).toBeDisabled();
    expect(reset).toHaveAccessibleDescription('Not available yet.');
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveAccessibleDescription('Untick yourself.');
  });
});
