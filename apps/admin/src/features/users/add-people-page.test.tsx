import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AddPeoplePage, problemsOf, suggestUsername } from './add-people-page';
import { addMessages as m } from './messages';
import { owner, testSession } from './test-session';

const row = (over: Partial<Parameters<typeof problemsOf>[0][number]>) => ({ first: '', last: '', username: '', typed: false, domain: 'northwind.example', sendTo: '', ...over });

describe('AddPeoplePage', () => {
  it('suggests an address from the name', () => {
    expect(suggestUsername('Fémi', 'Adebayo-Cole')).toBe('femi.adebayocole');
    expect(suggestUsername('Kwame', '')).toBe('kwame');
  });

  it('says what to fix in each row', () => {
    expect(problemsOf([row({ last: 'Musa', username: 'musa' }), row({ first: 'Kofi', username: 'kofi', sendTo: 'kofi@example' }), row({})])).toEqual({ 0: m.needFirst(1), 1: m.badEmail(2) });
  });

  it('adds a row as one is filled in, and keeps adding people off until the server can create accounts', async () => {
    const { session, wrapper } = testSession([owner]);
    render(<AddPeoplePage session={session} tenantId="t-1" organisation="Northwind Studio" slot="0" crumbs={[]} crumbsLabel="Breadcrumb" />, { wrapper });
    const table = screen.getByRole('table', { name: m.rows });
    await userEvent.type(within(table).getByRole('textbox', { name: m.cell(m.first, 1) }), 'Femi');
    await userEvent.type(within(table).getByRole('textbox', { name: m.cell(m.last, 1) }), 'Adebayo');
    expect(within(table).getByRole('textbox', { name: m.cell(m.username, 1) })).toHaveValue('femi.adebayo');
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByText(m.ready(1))).toBeInTheDocument();
    const add = screen.getByRole('button', { name: m.add(1) });
    expect(add).toBeDisabled();
    expect(add).toHaveAccessibleDescription(m.later);
    expect(screen.getByText(m.later)).toBeInTheDocument();
  });

  it('marks a missing first name only once the row is left, on the field itself', async () => {
    const { session, wrapper } = testSession([owner]);
    render(<AddPeoplePage session={session} tenantId="t-1" organisation="Northwind Studio" slot="0" crumbs={[]} crumbsLabel="Breadcrumb" />, { wrapper });
    await userEvent.type(screen.getByRole('textbox', { name: m.cell(m.last, 1) }), 'Musa');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.click(document.body);
    expect(screen.getByRole('alert')).toHaveTextContent(m.needFirst(1));
    expect(screen.getByRole('textbox', { name: m.cell(m.first, 1) })).toHaveAccessibleDescription(m.needFirst(1));
  });
});
