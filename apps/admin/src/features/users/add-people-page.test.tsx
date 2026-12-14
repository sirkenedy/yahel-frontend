import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@yahel/api-client';
import type { MemberAddressCheck } from '@yahel/api-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addressesToCheck, failureOf, problemsOf, suggestUsername } from './add-people';
import { AddPeoplePage } from './add-people-page';
import { addMessages as m } from './messages';
import { owner, testSession } from './test-session';

const row = (over: Partial<Parameters<typeof problemsOf>[0][number]>) => ({ first: '', last: '', username: '', typed: false, domain: 'northwind.example', sendTo: '', ...over });

const free = (address: string): MemberAddressCheck => ({ address, available: true, suggestions: [] });

/** A session whose address check answers from `answer`, and whose create answers with `create`. */
function setup(answer: (address: string) => MemberAddressCheck = free, create = vi.fn()) {
  const addressAvailability = vi.fn<(body: { addresses: { username: string; domain: string }[] }, signal?: AbortSignal) => Promise<{ items: MemberAddressCheck[] }>>(async ({ addresses }) => ({ items: addresses.map(({ username, domain }) => answer(`${username}@${domain}`)) }));
  const harness = testSession([owner], { addressAvailability, create });
  render(<AddPeoplePage session={harness.session} tenantId="t-1" organisation="Northwind Studio" slot="0" crumbs={[]} crumbsLabel="Breadcrumb" />, { wrapper: harness.wrapper });
  return { ...harness, addressAvailability, create };
}

const box = (column: string, n: number) => screen.getByRole('textbox', { name: m.cell(column, n) });

/** Types with the fake clock, so the pause before the address check can be stepped over. */
const typeInto = async (element: HTMLElement, text: string) => {
  await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).type(element, text);
};

const settle = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
};

describe('add people: the rows', () => {
  it('suggests an address from the name', () => {
    expect(suggestUsername('Fémi', 'Adebayo-Cole')).toBe('femi.adebayocole');
    expect(suggestUsername('Kwame', '')).toBe('kwame');
  });

  it('says what to fix in each row, in the board’s words', () => {
    const problems = problemsOf([
      row({ last: 'Musa', username: 'musa' }),
      row({ first: 'Kofi', username: 'kofi.asante', sendTo: 'kofi@example' }),
      row({ first: 'Ada', username: 'ada' }),
      row({ first: 'Ama', username: 'ama_k' }),
      row({ first: 'Kofi', username: 'kofi.asante' }),
      row({}),
    ]);
    expect(Object.fromEntries(Object.entries(problems).map(([index, problem]) => [index, problem.text]))).toEqual({
      0: m.needFirst(1),
      1: m.badEmail(2),
      2: m.usernameLength(3),
      3: m.badUsername(4),
      4: m.sameAs(5, 2),
    });
  });

  it('asks about well-formed addresses only, each once', () => {
    expect(addressesToCheck([row({ username: 'kofi' }), row({ username: 'kofi' }), row({ username: 'ab' }), row({ username: 'femi.adebayo' })])).toEqual(['femi.adebayo@northwind.example', 'kofi@northwind.example']);
  });

  it('marks a missing first name only once the row is left, on the field itself', async () => {
    setup();
    await userEvent.type(box(m.last, 1), 'Musa');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.click(document.body);
    expect(screen.getByRole('alert')).toHaveTextContent(m.needFirst(1));
    expect(box(m.first, 1)).toHaveAccessibleDescription(m.needFirst(1));
  });
});

describe('add people: checking addresses as they are typed', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it('checks every row’s address in one request once typing pauses, and says nothing of a free one', async () => {
    const { addressAvailability } = setup();
    await typeInto(box(m.first, 1), 'Femi');
    await typeInto(box(m.last, 1), 'Adebayo');
    await typeInto(box(m.first, 2), 'Kwame');
    await settle();
    await waitFor(() => expect(addressAvailability).toHaveBeenCalled());
    expect(addressAvailability.mock.lastCall![0]).toEqual({ addresses: [{ username: 'femi.adebayo', domain: 'northwind.example' }, { username: 'kwame', domain: 'northwind.example' }] });
    expect(addressAvailability.mock.lastCall![1]).toBeUndefined();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says a taken address is taken and offers the free ones close to it, which fill the row when picked', async () => {
    setup((address) => (address === 'kofi@northwind.example' ? { address, available: false, suggestions: ['kofi.asante@northwind.example', 'asante.kofi@northwind.example'] } : free(address)));
    await typeInto(box(m.first, 1), 'Kofi');
    await settle();
    const alert = await screen.findByRole('alert');
    const said = 'kofi@northwind.example is taken. Try kofi.asante or asante.kofi.';
    expect(alert).toHaveTextContent(said);
    expect(box(m.username, 1)).toHaveAccessibleDescription(/^kofi@northwind\.example is taken\. Try kofi\.asante or asante\.kofi/);
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(within(alert).getByRole('button', { name: 'kofi.asante' }));
    expect(box(m.username, 1)).toHaveValue('kofi.asante');
    await settle();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('says when the domain isn’t a verified domain of the organisation', async () => {
    setup((address) => ({ address, available: false, suggestions: [], code: 'DOMAIN_NOT_VERIFIED' }));
    await typeInto(box(m.first, 1), 'Kwame');
    await settle();
    expect(await screen.findByRole('alert')).toHaveTextContent(m.domainNotVerified('northwind.example'));
    expect(screen.getByRole('combobox', { name: m.domainFor(1) })).toHaveAccessibleDescription(m.domainNotVerified('northwind.example'));
  });
});

describe('add people: adding them', () => {
  it('adds everyone in one request, into the chosen unit, then lists each one’s details and whether they were sent', async () => {
    const create = vi.fn(async () => ({
      items: [
        { memberId: 'm-9', email: 'femi.adebayo@northwind.example', temporaryPassword: 'Xk7#pQ2mLw9a', sentTo: 'femi.a@example.com', ou: { _id: 'ou-lagos', name: 'Lagos office' } },
        { memberId: 'm-10', email: 'kwame@northwind.example', temporaryPassword: 'Pq9#zR4nTb2c', sentTo: null, ou: { _id: 'ou-lagos', name: 'Lagos office' } },
      ],
    }));
    setup(free, create);
    await userEvent.type(box(m.first, 1), 'Femi');
    await userEvent.type(box(m.last, 1), 'Adebayo');
    await userEvent.type(box(m.sendTo, 1), 'femi.a@example.com');
    await userEvent.type(box(m.first, 2), 'Kwame');
    await userEvent.selectOptions(await screen.findByRole('combobox', { name: new RegExp(`^${m.unit}`) }), 'Lagos office');
    expect(screen.getByText(m.ready(2))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: m.add(2) }));

    expect(create).toHaveBeenCalledWith({
      ouId: 'ou-lagos',
      people: [
        { firstName: 'Femi', lastName: 'Adebayo', username: 'femi.adebayo', domain: 'northwind.example', sendTo: 'femi.a@example.com' },
        { firstName: 'Kwame', lastName: undefined, username: 'kwame', domain: 'northwind.example', sendTo: undefined },
      ],
    });
    expect(await screen.findByRole('heading', { level: 1, name: m.done.title(2) })).toBeInTheDocument();
    const [femi, kwame] = within(screen.getByRole('list', { name: m.done.list })).getAllByRole('listitem');
    expect(femi).toHaveTextContent('Femi Adebayo');
    expect(femi).toHaveTextContent('femi.adebayo@northwind.example');
    expect(femi).toHaveTextContent('Lagos office');
    expect(femi).toHaveTextContent(m.done.sentTo('femi.a@example.com'));
    expect(kwame).toHaveTextContent(m.done.notSent);
    expect(screen.getByRole('link', { name: m.done.back })).toHaveAttribute('href', '/u/0/users');

    await userEvent.click(screen.getByRole('button', { name: m.done.more }));
    expect(screen.getByRole('heading', { level: 1, name: m.title })).toBeInTheDocument();
    expect(box(m.first, 1)).toHaveValue('');
  });

  it('stops before sending when a row has something to fix, and shows every problem', async () => {
    const create = vi.fn();
    setup(free, create);
    await userEvent.type(box(m.last, 1), 'Musa');
    await userEvent.type(box(m.first, 2), 'Kofi');
    await userEvent.type(box(m.sendTo, 2), 'kofi@example');
    await userEvent.click(screen.getByRole('button', { name: m.add(2) }));
    expect(create).not.toHaveBeenCalled();
    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual([m.needFirst(1), m.badEmail(2)]);
  });

  it('puts the server’s refusals on the rows it names', async () => {
    const create = vi.fn(async () => {
      throw new ApiError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Some people could not be created',
        details: { rows: [{ index: 0, field: 'username', code: 'ADDRESS_UNAVAILABLE' }, { index: 1, field: 'sendTo', code: 'VALIDATION_ERROR' }] },
      });
    });
    setup(free, create);
    await userEvent.type(box(m.first, 1), 'Kofi');
    await userEvent.type(box(m.first, 2), 'Kwame');
    await userEvent.click(screen.getByRole('button', { name: m.add(2) }));
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
    expect(box(m.username, 1)).toHaveAccessibleDescription(m.taken('kofi@northwind.example'));
    expect(box(m.sendTo, 2)).toHaveAccessibleDescription(m.noSendTo(2));
    await userEvent.type(box(m.sendTo, 2), 'kwame@example.com');
    expect(box(m.sendTo, 2)).not.toHaveAccessibleDescription();
  });

  it('says how many seats are used when the plan is full', async () => {
    const create = vi.fn(async () => {
      throw new ApiError({ status: 402, code: 'SEAT_LIMIT_REACHED', message: 'x', details: { limit: 10, used: 10, requested: 1 } });
    });
    setup(free, create);
    await userEvent.type(box(m.first, 1), 'Kwame');
    await userEvent.click(screen.getByRole('button', { name: m.add(1) }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You’ve used 10 of 10 seats');
  });

  it('names the other batch refusals plainly', () => {
    expect(failureOf(new ApiError({ status: 402, code: 'TRIAL_SEAT_LIMIT_EXCEEDED', message: 'x', details: { maxSeats: 10 } })).text).toBe(m.failed.trialSeats(10));
    expect(failureOf(new ApiError({ status: 402, code: 'SUBSCRIPTION_REQUIRED', message: 'x' }))).toEqual({ text: m.failed.subscription, billing: true });
    expect(failureOf(new ApiError({ status: 402, code: 'SEAT_LIMIT_REACHED', message: 'x' })).text).toBe(m.failed.seatsUnknown);
    expect(failureOf(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' })).text).toBe(m.failed.offline);
    expect(failureOf(new Error('x')).text).toBe(m.failed.server);
  });

  it('sends the administrator to Billing before the trial has started', async () => {
    const create = vi.fn(async () => {
      throw new ApiError({ status: 402, code: 'SUBSCRIPTION_REQUIRED', message: 'x' });
    });
    setup(free, create);
    await userEvent.type(box(m.first, 1), 'Kwame');
    await userEvent.click(screen.getByRole('button', { name: m.add(1) }));
    expect(await screen.findByRole('alert')).toHaveTextContent(m.failed.subscription);
    expect(screen.getByRole('link', { name: m.failed.billing })).toHaveAttribute('href', '/u/0/billing');
  });
});
