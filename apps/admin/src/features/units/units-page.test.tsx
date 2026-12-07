import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@yahel/api-client';
import { describe, expect, it, vi } from 'vitest';
import { notify } from '../../toast';
import type * as Toast from '../../toast';
import { unitsMessages as m } from './messages';
import { people, person, testSession } from './test-session';
import { UnitsPage } from './units-page';

vi.mock('../../toast', async (original) => ({ ...(await original<typeof Toast>()), notify: vi.fn() }));

const open = async (overrides: Parameters<typeof testSession>[0] = {}) => {
  const env = testSession(overrides);
  render(<UnitsPage session={env.session} tenantId="t-1" organisation="Northwind Studio" slot="0" crumbs={[]} crumbsLabel="Breadcrumb" />, { wrapper: env.wrapper });
  await screen.findByRole('list', { name: m.table });
  return env;
};
const rowOf = (name: string) => within(screen.getByRole('list', { name: m.table })).getAllByRole('listitem').find((row) => row.querySelector('.units-row__unit')?.textContent === name)!;
const menu = async (name: string, item: string) => {
  await userEvent.click(within(rowOf(name)).getByRole('button', { name: m.actions(name) }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${item}`) }));
};

describe('UnitsPage', () => {
  it('shows the tree with tags, direct counts and the counts including sub-units', async () => {
    await open();
    expect(screen.getByText(m.subline(5, 6))).toBeInTheDocument();
    expect(within(rowOf('Northwind Studio')).getByText(m.topLevel)).toBeInTheDocument();
    expect(within(rowOf('Guests')).getByText(m.forGuests)).toBeInTheDocument();
    expect(within(rowOf('Guests')).getByText(m.managed)).toBeInTheDocument();
    expect(within(rowOf('Guests')).queryByRole('button', { name: m.actions('Guests') })).not.toBeInTheDocument();
    expect(within(rowOf('Lagos office')).getByRole('button', { name: m.showPeople(2, 'Lagos office') })).toBeInTheDocument();
    expect(within(rowOf('Lagos office')).getByText(m.including(4))).toBeInTheDocument();
  });

  it('searches names and descriptions, and folds units away', async () => {
    await open();
    await userEvent.type(screen.getByRole('searchbox', { name: m.search }), 'brand');
    expect(screen.getByRole('status')).toHaveTextContent(m.matches(1, 'brand'));
    expect(within(rowOf('Design team')).getByText(m.inPath('Northwind Studio › Lagos office'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: m.clearSearch }));
    await userEvent.click(screen.getByRole('button', { name: m.collapseAll }));
    expect(rowOf('Design team')).toBeUndefined();
    expect(screen.getByRole('button', { name: m.expandAll })).toBeInTheDocument();
  });

  it('keeps the top level from moving or deleting, and its name from being edited', async () => {
    await open();
    expect(within(rowOf('Northwind Studio')).getByRole('button', { name: m.rootMoveOff })).toBeDisabled();
    await userEvent.click(within(rowOf('Northwind Studio')).getByRole('button', { name: m.actions('Northwind Studio') }));
    expect(screen.queryByRole('menuitem', { name: m.menu.delete })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: m.menu.move })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: new RegExp(`^${m.menu.edit}`) })).toHaveAttribute('aria-disabled', 'true');
  });

  it('creates a unit where it is put, with Guests off as a parent and a taken name said beside the field', async () => {
    const env = await open();
    await userEvent.click(screen.getByRole('button', { name: m.create }));
    const dialog = await screen.findByRole('dialog', { name: m.creating.title });
    await userEvent.type(within(dialog).getByRole('textbox', { name: m.name }), 'Lagos office');
    await userEvent.click(within(dialog).getByRole('button', { name: m.creating.submit }));
    expect(within(dialog).getByText(m.creating.taken('Lagos office', 'Northwind Studio'))).toBeInTheDocument();
    expect(env.api.tenants.units.create).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: m.creating.changeLabel }));
    const picker = await screen.findByRole('dialog', { name: m.creating.pickTitle });
    expect(within(picker).getByRole('radio', { name: /^Guests/ })).toBeDisabled();
    expect(within(picker).getByRole('radio', { name: /^Guests/ })).toHaveTextContent(m.why.guestsNoSubUnits);
    await userEvent.click(within(picker).getByRole('radio', { name: /^Lagos office/ }));
    await userEvent.click(within(picker).getByRole('button', { name: m.creating.putHere }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: m.creating.title })).getByRole('button', { name: m.creating.submit }));
    await waitFor(() => expect(env.api.tenants.units.create).toHaveBeenCalledWith({ name: 'Lagos office', description: undefined, parentId: 'ou-lagos' }));
    expect(notify).toHaveBeenCalledWith(m.creating.done('Lagos office', 'Northwind Studio › Lagos office'));
  });

  it('says a name the server finds taken beside the field', async () => {
    await open({ units: { create: vi.fn(async () => Promise.reject(new ApiError({ status: 409, code: 'DUPLICATE_RECORD', message: 'taken' }))) } });
    await userEvent.click(screen.getByRole('button', { name: m.create }));
    const dialog = await screen.findByRole('dialog', { name: m.creating.title });
    await userEvent.type(within(dialog).getByRole('textbox', { name: m.name }), 'Finance');
    await userEvent.click(within(dialog).getByRole('button', { name: m.creating.submit }));
    expect(await within(dialog).findByText(m.creating.taken('Finance', 'Northwind Studio'))).toBeInTheDocument();
  });

  it('sends only what changed when editing', async () => {
    const env = await open();
    await menu('Design team', m.menu.edit);
    const dialog = await screen.findByRole('dialog', { name: m.edit.title('Design team') });
    const field = within(dialog).getByRole('textbox', { name: new RegExp(`^${m.description}`) });
    await userEvent.clear(field);
    await userEvent.type(field, 'Brand');
    await userEvent.click(within(dialog).getByRole('button', { name: m.edit.save }));
    await waitFor(() => expect(env.api.tenants.units.update).toHaveBeenCalledWith('ou-design', { name: undefined, description: 'Brand' }));
  });

  it('moves a unit after a check, never into Guests, itself, a unit inside it or where it already is', async () => {
    const env = await open();
    await menu('Design team', m.menu.move);
    const dialog = await screen.findByRole('dialog', { name: m.move.title('Design team') });
    expect(within(dialog).getByRole('radio', { name: /^Guests/ })).toBeDisabled();
    expect(within(dialog).getByRole('radio', { name: /^Design team/ })).toHaveTextContent(m.why.itself);
    expect(within(dialog).getByRole('radio', { name: /^Media unit/ })).toHaveTextContent(m.why.inside);
    expect(within(dialog).getByRole('radio', { name: /^Lagos office/ })).toHaveTextContent(m.why.hereNow);
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Northwind Studio/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: m.continue }));
    const review = await screen.findByRole('dialog', { name: m.move.reviewTitle('Design team', 'Northwind Studio') });
    expect(within(review).getByText(m.move.people(2, 1))).toBeInTheDocument();
    await userEvent.click(within(review).getByRole('button', { name: m.move.submit }));
    await waitFor(() => expect(env.api.tenants.units.move).toHaveBeenCalledWith('ou-design', 'ou-root'));
    expect(notify).toHaveBeenCalledWith(m.move.done('Design team', 'Northwind Studio'));
  });

  it('explains what is left when the server says a unit is not empty', async () => {
    await open({ units: { remove: vi.fn(async () => Promise.reject(new ApiError({ status: 422, code: 'OU_NOT_EMPTY', message: 'not empty', details: { people: 1, subUnits: [] } }))) } });
    await menu('Media unit', m.menu.delete);
    const confirm = await screen.findByRole('alertdialog', { name: m.remove.title('Media unit') });
    await userEvent.click(within(confirm).getByRole('button', { name: m.remove.submit }));
    const blocked = await screen.findByRole('alertdialog', { name: m.blocked.title('Media unit') });
    expect(within(blocked).getByText(m.blocked.people(1))).toBeInTheDocument();
    expect(within(blocked).getByRole('button', { name: m.blocked.movePeople })).toBeInTheDocument();
  });

  it('moves a unit’s people through the confirmation, then offers to delete it once empty', async () => {
    const env = await open();
    await menu('Lagos office', m.menu.delete);
    const blocked = await screen.findByRole('alertdialog', { name: m.blocked.title('Lagos office') });
    expect(within(blocked).getByText(m.blocked.subUnits(1, ['Design team']))).toBeInTheDocument();
    await userEvent.click(within(blocked).getByRole('button', { name: m.blocked.movePeople }));

    const panel = await screen.findByRole('dialog', { name: m.people.title('Lagos office') });
    await within(panel).findByRole('list', { name: m.people.list('Lagos office') });
    await userEvent.click(within(panel).getByRole('checkbox', { name: m.people.selectAll('Lagos office') }));
    expect(within(panel).getByText(m.people.selected(2))).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: m.people.moveOut }));
    const pick = await screen.findByRole('dialog', { name: m.people.pickTitle('2 people') });
    expect(within(pick).getByRole('radio', { name: /^Guests/ })).toHaveTextContent(m.why.onlyGuests);
    expect(within(pick).getByRole('radio', { name: /^Lagos office/ })).toHaveTextContent(m.why.theyreHere);
    await userEvent.click(within(pick).getByRole('radio', { name: /^Northwind Studio/ }));
    await userEvent.click(within(pick).getByRole('button', { name: m.continue }));
    const confirm = await screen.findByRole('dialog', { name: 'Move 2 people to Northwind Studio?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Move 2 people' }));
    await waitFor(() => expect(env.api.tenants.members.bulkMove).toHaveBeenCalledWith(['m-tunde', 'm-kofi'], 'ou-root'));
    expect(await screen.findByText(m.people.emptyTitle('Lagos office', true))).toBeInTheDocument();
    expect(screen.getByText(m.people.kidsLeft('Lagos office', 1))).toBeInTheDocument();
  });

  it('names who a bulk move left where they were, and why', async () => {
    await open({ members: { bulkMove: vi.fn(async (ids: readonly string[]) => ({ succeeded: ids.slice(1), failed: [{ memberId: ids[0], code: 'MEMBER_SELF_ACTION_FORBIDDEN' }] })) } });
    await userEvent.click(within(rowOf('Lagos office')).getByRole('button', { name: m.showPeople(2, 'Lagos office') }));
    const panel = await screen.findByRole('dialog', { name: m.people.title('Lagos office') });
    await within(panel).findByRole('list', { name: m.people.list('Lagos office') });
    await userEvent.click(within(panel).getByRole('checkbox', { name: m.people.selectAll('Lagos office') }));
    await userEvent.click(within(panel).getByRole('button', { name: m.people.moveOut }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: m.people.pickTitle('2 people') })).getByRole('radio', { name: /^Northwind Studio/ }));
    await userEvent.click(screen.getByRole('button', { name: m.continue }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Move 2 people to Northwind Studio?' })).getByRole('button', { name: 'Move 2 people' }));
    expect(await screen.findByText(m.people.partly(1, 2))).toBeInTheDocument();
    expect(screen.getByText(m.people.notMoved('Tunde Bakare', m.refused.self))).toBeInTheDocument();
  });

  it('pages a unit’s people 50 at a time and asks for the next page on Show more', async () => {
    const more = person('m-ada', 'Ada Obi', 'ou-lagos');
    const list = vi.fn(async (query: { page?: number }) =>
      query.page === 2
        ? { items: [more], meta: { page: 2, limit: 50, total: 3, totalPages: 2, nextPage: null, previousPage: 1 } }
        : { items: people.slice(0, 2), meta: { page: 1, limit: 50, total: 3, totalPages: 2, nextPage: 2, previousPage: null } },
    );
    await open({ members: { list } });
    await userEvent.click(within(rowOf('Lagos office')).getByRole('button', { name: m.showPeople(2, 'Lagos office') }));
    const panel = await screen.findByRole('dialog', { name: m.people.title('Lagos office') });
    await within(panel).findByRole('list', { name: m.people.list('Lagos office') });
    expect(within(panel).getByText(m.people.lede(3))).toBeInTheDocument();
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ ouIds: ['ou-lagos'], includeSubUnits: false, sort: 'name', order: 'ASC', page: 1, limit: 50 }));
    await userEvent.click(within(panel).getByRole('checkbox', { name: m.people.select('Kofi Mensah') }));
    await userEvent.click(within(panel).getByRole('button', { name: m.people.showMore }));
    await waitFor(() => expect(list).toHaveBeenCalledWith(expect.objectContaining({ ouIds: ['ou-lagos'], page: 2, limit: 50 })));
    expect(await within(panel).findByRole('link', { name: 'Ada Obi' })).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: m.people.showMore })).not.toBeInTheDocument();
    expect(within(panel).getByText(m.people.selected(1))).toBeInTheDocument();
  });

  it('says when the next page of a unit’s people fails, and tries it again', async () => {
    let failNext = true;
    const list = vi.fn(async (query: { page?: number }) => {
      if (query.page !== 2) return { items: people.slice(0, 2), meta: { page: 1, limit: 50, total: 3, totalPages: 2, nextPage: 2, previousPage: null } };
      if (failNext) {
        failNext = false;
        throw new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x' });
      }
      return { items: [person('m-ada', 'Ada Obi', 'ou-lagos')], meta: { page: 2, limit: 50, total: 3, totalPages: 2, nextPage: null, previousPage: 1 } };
    });
    await open({ members: { list } });
    await userEvent.click(within(rowOf('Lagos office')).getByRole('button', { name: m.showPeople(2, 'Lagos office') }));
    const panel = await screen.findByRole('dialog', { name: m.people.title('Lagos office') });
    await userEvent.click(await within(panel).findByRole('button', { name: m.people.showMore }));
    expect(await within(panel).findByText(m.people.moreFailed)).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Kofi Mensah' })).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: m.tryAgain }));
    expect(await within(panel).findByRole('link', { name: 'Ada Obi' })).toBeInTheDocument();
    expect(within(panel).queryByText(m.people.moreFailed)).not.toBeInTheDocument();
  });

  it('fetches the units again when the server says one has gone', async () => {
    const env = await open({ units: { update: vi.fn(async () => Promise.reject(new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'gone' }))) } });
    await menu('Design team', m.menu.edit);
    const dialog = await screen.findByRole('dialog', { name: m.edit.title('Design team') });
    await userEvent.type(within(dialog).getByRole('textbox', { name: m.name }), ' 2');
    await userEvent.click(within(dialog).getByRole('button', { name: m.edit.save }));
    expect(await within(dialog).findByText(m.refused.gone)).toBeInTheDocument();
    await waitFor(() => expect(env.api.tenants.units.list).toHaveBeenCalledTimes(2));
  });

  it('says why the units could not be loaded, with a way to try again', async () => {
    const env = testSession({ units: { list: vi.fn(async () => Promise.reject(new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x' }))) } });
    render(<UnitsPage session={env.session} tenantId="t-1" organisation="Northwind Studio" slot="0" crumbs={[]} crumbsLabel="Breadcrumb" />, { wrapper: env.wrapper });
    expect(await screen.findByText(m.failed)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: m.tryAgain })).toBeInTheDocument();
  });
});
