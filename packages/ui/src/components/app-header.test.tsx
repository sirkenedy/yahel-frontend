import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppHeader } from './app-header';

const header = (props: Partial<Parameters<typeof AppHeader>[0]> = {}) =>
  render(<AppHeader homeHref="/u/0/" label="Yahel Account" product="account" help={{ href: 'https://yahel.example/help', label: 'Help' }} menu={<button type="button">Account: amara@yahel.example</button>} {...props} />);

describe('AppHeader', () => {
  it('has the mark leading home, then Help, then the avatar, in that order', () => {
    header();
    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('link', { name: 'Yahel Account' })).toHaveAttribute('href', '/u/0/');
    const parts = [...banner.querySelectorAll('a, button')].map((part) => part.getAttribute('aria-label') ?? part.textContent);
    expect(parts).toEqual(['Yahel Account', 'Help', 'Account: amara@yahel.example']);
    expect(within(banner).getByRole('link', { name: 'Help' })).toHaveAttribute('target', '_blank');
  });

  it('leaves Help out when there is no address for it', () => {
    header({ help: null });
    expect(screen.queryByRole('link', { name: 'Help' })).not.toBeInTheDocument();
  });

  it('puts the side menu button before the mark and an app’s own part between the mark and Help', () => {
    header({ start: <button type="button">Show menu</button>, children: <input aria-label="Search" /> });
    const banner = screen.getByRole('banner');
    const order = [...banner.querySelectorAll('a, button, input')].map((part) => part.getAttribute('aria-label') ?? part.textContent);
    expect(order).toEqual(['Show menu', 'Yahel Account', 'Search', 'Help', 'Account: amara@yahel.example']);
    expect(within(banner).getByRole('textbox', { name: 'Search' }).closest('.ws-app-header__middle')).not.toBeNull();
  });

  it('offers no light or dark switch', () => {
    header();
    expect(screen.queryByRole('button', { name: /mode$/ })).not.toBeInTheDocument();
  });
});
