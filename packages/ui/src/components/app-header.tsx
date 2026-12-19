import { Link } from 'react-aria-components';
import type { ReactNode } from 'react';
import { AdminMark } from './console/admin-mark';
import { FlowIcon } from './flow/flow-icon';

export interface AppHeaderProps {
  /** Where the mark leads: the app's home. */
  homeHref: string;
  /** The mark's accessible name: "Yahel Account", "Yahel Admin". */
  label: string;
  /** The app's name after the mark: "account", "admin". */
  product: string;
  /** Before the mark: the button that shows or hides the app's side menu, where it has one. */
  start?: ReactNode;
  /** Between the mark and Help, for what one app needs there (Admin's search). */
  children?: ReactNode;
  help: { href: string; label: string } | null;
  /** The avatar that opens the account menu (`AccountMenu`). */
  menu: ReactNode;
}

/**
 * Every app's header, the same everywhere: the Yahel mark and the app's name on the left; Help and the avatar that opens
 * the account menu on the right. An app adds only what fits these slots.
 */
export function AppHeader({ homeHref, label, product, start, children, help, menu }: AppHeaderProps) {
  return (
    <header className="ws-app-header">
      {start}
      <Link className="ws-app-header__home" href={homeHref} aria-label={label}>
        <AdminMark label={label} word="yahel" product={product} />
      </Link>
      <div className="ws-app-header__middle">{children}</div>
      {help ? (
        <a className="ws-app-header__icon" href={help.href} target="_blank" rel="noopener noreferrer" aria-label={help.label} title={help.label}>
          <FlowIcon name="help" />
        </a>
      ) : null}
      {menu}
    </header>
  );
}
