import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RowActions } from './row-actions';

describe('RowActions', () => {
  it('draws the quick actions as named icon buttons or links, and every action under ⋮', async () => {
    const onAction = vi.fn();
    render(
      <RowActions
        quick={[
          { id: 'resend', label: 'Resend invitation to Ada', icon: 'mail' },
          { id: 'email', label: 'Email Ada', icon: 'envelope', href: 'mailto:ada@client.example' },
        ]}
        menuLabel="More actions for Ada"
        items={[
          { id: 'groups', label: 'Add to groups' },
          { id: 'remove', label: 'Remove guest', tone: 'danger' },
        ]}
        onAction={onAction}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Resend invitation to Ada' }));
    expect(onAction).toHaveBeenLastCalledWith('resend');
    expect(screen.getByRole('link', { name: 'Email Ada' })).toHaveAttribute('href', 'mailto:ada@client.example');

    await userEvent.click(screen.getByRole('button', { name: 'More actions for Ada' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Resend invitation to Ada', 'Email Ada', 'Add to groups', 'Remove guest']);
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Remove guest' }));
    expect(onAction).toHaveBeenLastCalledWith('remove');
  });

  it('keeps an off quick action from acting, and draws no link for it', async () => {
    const onAction = vi.fn();
    render(<RowActions quick={[{ id: 'email', label: 'Email Ada', icon: 'envelope', href: 'mailto:x', isDisabled: true, reason: 'Admin doesn’t have their address yet.' }]} menuLabel="More actions for Ada" items={[]} onAction={onAction} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Email Ada' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Email Ada' })).toHaveAccessibleDescription('Admin doesn’t have their address yet.');
  });
});
