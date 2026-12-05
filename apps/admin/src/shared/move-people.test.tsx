import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { units } from '../features/users/test-session';
import { MovePeople, movedMessage } from './move-people';

const unit = (id: string) => units.find((one) => one._id === id)!;
const kofi = { id: 'm-kofi', name: 'Kofi Mensah', firstName: 'Kofi' };
const tunde = { id: 'm-tunde', name: 'Tunde Bakare', firstName: 'Tunde' };

describe('MovePeople', () => {
  it('speaks of one person by name, as the person page’s confirmation does', async () => {
    const onConfirm = vi.fn();
    render(<MovePeople isOpen people={[kofi]} from={[unit('ou-lagos')]} to={unit('ou-design')} units={units} onConfirm={onConfirm} onCancel={vi.fn()} />);
    const view = screen.getByRole('dialog', { name: 'Move Kofi Mensah to Design team?' });
    expect(view).toHaveTextContent('Northwind Studio › Lagos office');
    expect(view).toHaveTextContent('Northwind Studio › Lagos office › Design team');
    expect(view).toHaveTextContent('Kofi gets Design team’s settings and apps instead of Lagos office’s. Apps turned off in Design team stop working for them.');
    expect(view).toHaveTextContent('Kofi’s account, email address, files and groups stay the same.');
    expect(view).toHaveTextContent('Changes can take up to 24 hours to reach everyone.');
    await userEvent.click(within(view).getByRole('button', { name: 'Move Kofi' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('counts several people from different units, as the Users list’s confirmation does', () => {
    render(<MovePeople isOpen people={[kofi, tunde]} from={[unit('ou-root'), unit('ou-design')]} to={unit('ou-lagos')} units={units} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    const view = screen.getByRole('dialog', { name: 'Move 2 people to Lagos office?' });
    expect(view).toHaveTextContent('2 different units');
    expect(view).toHaveTextContent('They get Lagos office’s settings and apps. Apps turned off in Lagos office stop working for them.');
    expect(view).toHaveTextContent('Their accounts, email addresses, files and groups stay the same.');
    expect(within(view).getByRole('button', { name: 'Move 2 people' })).toBeInTheDocument();
  });

  it('says a note before the changes when it is given one', () => {
    render(<MovePeople isOpen people={[kofi]} from={[unit('ou-lagos')]} to={unit('ou-design')} units={units} note="Chidi Eze stays in Guests." onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Move Kofi Mensah to Design team?' })).toHaveTextContent('Chidi Eze stays in Guests.Kofi gets');
  });

  it('says who moved where once it is done', () => {
    expect(movedMessage([kofi], unit('ou-design'))).toBe('Kofi Mensah moved to Design team. Changes can take up to 24 hours to reach everyone.');
    expect(movedMessage([kofi, tunde], unit('ou-lagos'))).toBe('2 people moved to Lagos office. Changes can take up to 24 hours to reach everyone.');
  });
});
