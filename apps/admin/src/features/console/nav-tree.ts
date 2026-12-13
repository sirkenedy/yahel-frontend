import type { ConsoleCrumb, ConsoleIconName, ConsoleNavItem } from '@yahel/ui';
import { pathTo } from '@yahel/ui';
import { navTitles, navWords } from './messages';

export type NavId = keyof typeof navWords;

interface Node {
  id: NavId;
  icon?: ConsoleIconName;
  kids?: readonly Node[];
}

/** The whole Workspace-style menu, as designed. Pages that are built have their own address; the rest open the "later" page. */
const tree: readonly Node[] = [
  { id: 'home', icon: 'home-outline' },
  { id: 'dashboard', icon: 'bar-chart' },
  {
    id: 'directory',
    icon: 'people-outline',
    kids: [{ id: 'users' }, { id: 'guests' }, { id: 'groups' }, { id: 'audiences' }, { id: 'ous' }, { id: 'resources' }, { id: 'dirsettings' }, { id: 'extdirs' }, { id: 'unmanaged' }],
  },
  {
    id: 'apps',
    icon: 'grid',
    kids: [
      { id: 'appsOverview' },
      { id: 'yahelApps', kids: [{ id: 'status' }, { id: 'moderation' }, { id: 'appMail' }, { id: 'appCalendar' }, { id: 'appDrive' }, { id: 'appChat' }, { id: 'appMeet' }, { id: 'migrate' }] },
    ],
  },
  {
    id: 'security',
    icon: 'shield-outline',
    kids: [
      { id: 'secOverview' },
      { id: 'advisor' },
      { id: 'alerts' },
      { id: 'auth', kids: [{ id: 'twoStep' }, { id: 'passkeys' }, { id: 'pwRules' }, { id: 'recovery' }, { id: 'sso' }] },
      { id: 'access', kids: [{ id: 'dlp' }, { id: 'apiAccess' }, { id: 'context' }, { id: 'session' }] },
    ],
  },
  {
    id: 'data',
    icon: 'folder',
    kids: [{ id: 'dataOverview' }, { id: 'compliance', kids: [{ id: 'guides' }, { id: 'location' }, { id: 'cse' }] }, { id: 'impexp', kids: [{ id: 'import' }, { id: 'export' }, { id: 'download' }] }],
  },
  { id: 'billing', icon: 'card', kids: [{ id: 'subs' }, { id: 'payments' }, { id: 'buy' }, { id: 'upgradeSettings' }] },
  { id: 'account', icon: 'at', kids: [{ id: 'acctSettings' }, { id: 'roles' }, { id: 'domains', kids: [{ id: 'domOverview' }, { id: 'domManage' }, { id: 'allowlist' }] }] },
];

/** The pages with screens of their own, by the path after `/u/<slot>/`. */
const built = { home: '', users: 'users', guests: 'guests', groups: 'groups', audiences: 'audiences', ous: 'units', resources: 'resources', dirsettings: 'directory-settings', appsOverview: 'apps', secOverview: 'security', subs: 'billing', domManage: 'domains' } as const satisfies Partial<Record<NavId, string>>;
type BuiltId = keyof typeof built;

const isBuilt = (id: string): id is BuiltId => id in built;
export const isNavId = (id: string): id is NavId => id in navWords;

/** The address of a page of the menu, as the account in `slot`. A page without screens opens the "later" page. */
export const navHref = (slot: string, id: NavId) => (isBuilt(id) ? `/u/${slot}/${built[id]}` : `/u/${slot}/later/${id}`);

/** The menu for the account in `slot`. */
export const navItems = (slot: string): ConsoleNavItem[] => {
  const build = (node: Node): ConsoleNavItem => ({
    id: node.id,
    label: navWords[node.id].label,
    icon: node.icon,
    ...(node.kids ? { children: node.kids.map(build) } : { href: navHref(slot, node.id) }),
  });
  return tree.map(build);
};

/** Which page of the menu an address shows: `/u/0/users/abc` is Users. */
export function navIdOf(pathname: string): NavId | null {
  const rest = pathname.replace(/^\/u\/[^/]+\/?/, '').replace(/\/$/, '');
  const [first, second] = rest.split('/');
  if (first === 'later') return second && isNavId(second) ? second : null;
  const found = (Object.entries(built) as [BuiltId, string][]).find(([, path]) => path === (first ?? ''));
  return found ? found[0] : null;
}

/** The trail to a page, as crumbs; a built page's crumb links to it. */
export const crumbsOf = (slot: string, id: NavId): ConsoleCrumb[] =>
  pathTo(navItems(slot), id).map((item) => ({ label: item.label, href: item.href }));

/** Every page of the menu, with where it sits, for the search. */
export const navPages = (slot: string) => {
  const pages: { id: NavId; label: string; detail: string; href: string }[] = [];
  const walk = (items: readonly ConsoleNavItem[], trail: string[]) => {
    for (const item of items) {
      if (item.children) walk(item.children, [...trail, item.label]);
      else if (item.href) pages.push({ id: item.id as NavId, label: item.label, detail: [...trail, item.label].join(' › '), href: item.href });
    }
  };
  walk(navItems(slot), []);
  return pages;
};

/** A page's own name: an "Overview" is named after its section ("Data overview"), so no two pages share a title. */
export const pageTitleOf = (slot: string, id: NavId) => {
  const trail = pathTo(navItems(slot), id).map((item) => item.label);
  const label = trail[trail.length - 1] ?? navWords[id].label;
  return id.endsWith('Overview') && trail.length > 1 ? navTitles.overviewOf(trail[trail.length - 2] ?? label) : label;
};
