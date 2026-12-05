import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import type { AdminDashboard, BillingSummary } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand';
import { HomePage } from './home-page';
import { homeMessages as m } from './messages';

type Item = AdminDashboard['setup']['items'][number];
const ids: Item['id'][] = ['account', 'verify_domain', 'switch_on_mail', 'add_team', 'protect_mail'];

const billing = (over: Partial<BillingSummary> = {}): BillingSummary => ({
  id: 'b-1',
  plan: 'free',
  seats: { used: 4, limit: 10 },
  status: 'trialing',
  trial: { plan: 'business', convertedAt: null, daysLeft: 14, ended: false, endsAt: '2026-12-12T00:00:00Z', startedAt: '2026-11-28T00:00:00Z' },
  ...over,
});

/** The boards' example: Northwind Studio, 6 people, 2 invited, 2 of 6 with 2-step; `done` names the finished steps. */
const dashboard = (done: Item['id'][], over: Partial<AdminDashboard> = {}, available: Item['id'][] = ids): AdminDashboard => {
  const items = ids.map((id) => ({ id, done: done.includes(id), available: available.includes(id) }));
  return {
    billing: billing(),
    people: {
      total: 6,
      active: 4,
      invited: 2,
      suspended: 0,
      guests: 0,
      faces: [
        { memberId: 'm-1', displayName: 'Amara Okafor', photoUrl: null },
        { memberId: 'm-2', displayName: 'Tunde Bello', photoUrl: null },
        { memberId: 'm-3', displayName: null, photoUrl: null },
        { memberId: 'm-4', displayName: 'Kemi Martins', photoUrl: null },
        { memberId: 'm-5', displayName: 'Zed Extra', photoUrl: null },
      ],
    },
    primaryDomain: { _id: 'd-1', domain: 'northwind.example', ownership: done.includes('verify_domain') ? 'verified' : 'pending', mail: 'unavailable', protection: 'unavailable' },
    setup: { items, done: items.filter((item) => item.done && item.available).length, available: items.filter((item) => item.available).length },
    twoStep: { enrolled: 2, total: 6, required: 0, requiredNotEnrolled: 0 },
    ...over,
  };
};

const setup = (data: AdminDashboard | Error) => {
  const api = {
    tenants: {
      get: vi.fn(async () => ({ _id: 't-1', slug: 'northwind', displayName: 'Northwind Studio', status: 'active', primaryDomainId: null })),
      dashboard: vi.fn(async () => {
        if (data instanceof Error) throw data;
        return data;
      }),
    },
  };
  const store = createStore(() => ({ profile: { firstName: 'Amara' } }));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <HomePage session={{ admin: api, store } as unknown as AdminSession} tenantId="t-1" name="Northwind" slot="0" />
    </QueryClientProvider>,
  );
  return api;
};

const checklist = () => within(screen.getByRole('list', { name: m.checklistLabel }));

describe('HomePage', () => {
  it('reads Home from the dashboard in one call', async () => {
    const api = setup(dashboard(['account', 'add_team']));
    expect(await screen.findByText(m.people(6, 2))).toBeInTheDocument();
    expect(api.tenants.dashboard).toHaveBeenCalledTimes(1);
  });

  it('shows 2 of 5 with the verify step and banner while the domain is not verified', async () => {
    setup(dashboard(['account', 'add_team']));
    expect(screen.getByRole('heading', { level: 1, name: m.welcome('Amara') })).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: m.progressLabel(2, 5) })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: m.checklistTitle('Northwind Studio') })).toBeInTheDocument();
    expect(screen.getByText(m.checklistLeft(3, 20))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: m.verifyAction })).toHaveAttribute('href', '/u/0/setup');
    expect(checklist().getByRole('link', { name: m.verify })).toHaveAttribute('href', '/u/0/setup');
    expect(checklist().getAllByText(m.stepToDoLabel)).toHaveLength(3);
    expect(checklist().getByText(m.steps.team.detail(6))).toBeInTheDocument();
  });

  it('shows 3 of 5 with mail next, off with the reason, once the domain is verified', async () => {
    setup(dashboard(['account', 'verify_domain', 'add_team']));
    expect(await screen.findByRole('img', { name: m.progressLabel(3, 5) })).toBeInTheDocument();
    expect(screen.getByText(m.checklistLeft(2, 15))).toBeInTheDocument();
    const banner = screen.getByRole('region', { name: m.mailTitle('northwind.example') });
    const action = within(banner).getByRole('button', { name: m.mailAction });
    expect(action).toBeDisabled();
    expect(action).toHaveAccessibleDescription(m.mailWhy);
    expect(checklist().getByRole('button', { name: m.mailStep })).toHaveAccessibleDescription(m.mailWhy);
    expect(within(screen.getByRole('region', { name: m.domain })).getByText(m.verified)).toBeInTheDocument();
  });

  it('says setup is complete when every step is done', async () => {
    setup(dashboard(ids));
    expect(await screen.findByRole('heading', { level: 2, name: m.checklistDone })).toBeInTheDocument();
    expect(screen.getByText(m.checklistAllDone)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: m.progressLabel(5, 5) })).toBeInTheDocument();
    expect(checklist().getAllByText(m.stepDoneLabel)).toHaveLength(5);
    expect(screen.queryByRole('region', { name: m.mailTitle('northwind.example') })).not.toBeInTheDocument();
  });

  it('counts only the steps the server has built, and marks the others coming soon', async () => {
    setup(dashboard(['account', 'verify_domain'], {}, ['account', 'verify_domain', 'add_team']));
    expect(await screen.findByRole('img', { name: m.progressLabel(2, 3) })).toBeInTheDocument();
    expect(screen.getByText(m.checklistLeft(1, 5))).toBeInTheDocument();
    expect(checklist().getAllByText(m.stepSoonLabel)).toHaveLength(2);
  });

  it('shows the people, up to four faces, the domain, the trial and 2-step from the dashboard', async () => {
    setup(dashboard(['account', 'add_team']));
    const users = await screen.findByRole('region', { name: m.users });
    expect(within(users).getByText(m.people(6, 2))).toBeInTheDocument();
    expect(within(users).getByText('AO')).toBeInTheDocument();
    expect(within(users).getByText('KM')).toBeInTheDocument();
    expect(within(users).queryByText('ZE')).not.toBeInTheDocument();
    expect(within(users).getByRole('link', { name: m.resetPassword })).toHaveAttribute('href', '/u/0/users');
    const domain = screen.getByRole('region', { name: m.domain });
    expect(within(domain).getByText('northwind.example')).toBeInTheDocument();
    expect(within(domain).getByText(m.notVerified)).toBeInTheDocument();
    expect(within(domain).getByText(m.off)).toBeInTheDocument();
    expect(within(domain).getByText(m.notSetUp)).toBeInTheDocument();
    const card = screen.getByRole('region', { name: m.billing });
    expect(within(card).getByText('Free trial · 14 days left')).toBeInTheDocument();
    expect(within(card).getByText('Yahel Business, 4 of 10 people. First payment: Not available yet.')).toBeInTheDocument();
    expect(card).not.toHaveTextContent('₦');
    expect(within(screen.getByRole('region', { name: m.security })).getByText('2-step verification: 2 of 6 people')).toBeInTheDocument();
  });

  it('says the trial has ended once it has', async () => {
    setup(dashboard(['account'], { billing: billing({ status: 'trial_ended', trial: { plan: 'business', convertedAt: null, daysLeft: 0, ended: true, endsAt: '2026-11-30T00:00:00Z', startedAt: '2026-11-16T00:00:00Z' } }) }));
    const card = await screen.findByRole('region', { name: m.billing });
    expect(within(card).getByText(m.trialEnded)).toBeInTheDocument();
    expect(within(card).queryByText(/days left/)).not.toBeInTheDocument();
  });

  it('still names the plan that was trialled once the trial has ended', async () => {
    setup(dashboard(['account'], { billing: billing({ status: 'trial_ended', trial: { plan: 'business', convertedAt: null, daysLeft: 0, ended: true, endsAt: '2026-11-30T00:00:00Z', startedAt: '2026-11-16T00:00:00Z' } }) }));
    expect(await screen.findByText('Yahel Business, 4 of 10 people. First payment: Not available yet.')).toBeInTheDocument();
  });

  it('falls back to the plan paid for when a trial names none', async () => {
    setup(dashboard(['account'], { billing: billing({ plan: 'starter', trial: { plan: null, convertedAt: null, daysLeft: 14, ended: false, endsAt: '2026-12-12T00:00:00Z', startedAt: '2026-11-28T00:00:00Z' } }) }));
    expect(await screen.findByText('Yahel Starter, 4 of 10 people. First payment: Not available yet.')).toBeInTheDocument();
  });

  it('names the plan paid for outside a trial', async () => {
    setup(dashboard(['account'], { billing: billing({ status: 'active', plan: 'starter' }) }));
    const card = await screen.findByRole('region', { name: m.billing });
    expect(within(card).getByText('Yahel Starter')).toBeInTheDocument();
    expect(card).not.toHaveTextContent('Yahel Business');
  });

  it('does not offer mail while switching it on is not a step yet, and says setup is complete', async () => {
    setup(dashboard(['account', 'verify_domain', 'add_team'], {}, ['account', 'verify_domain', 'add_team']));
    expect(await screen.findByRole('heading', { level: 2, name: m.checklistDone })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: m.mailTitle('northwind.example') })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: m.mailStep })).not.toBeInTheDocument();
    expect(checklist().getAllByText(m.stepSoonLabel)).toHaveLength(2);
  });

  it('shows the complete state, never "0 steps left", when no step is available', async () => {
    setup(dashboard([], {}, []));
    expect(await screen.findByRole('heading', { level: 2, name: m.checklistDone })).toBeInTheDocument();
    expect(screen.getByText(m.checklistAllDone)).toBeInTheDocument();
    expect(screen.queryByText(/0 steps left/)).not.toBeInTheDocument();
  });

  it('asks for a domain when there is none', async () => {
    setup(dashboard(['account'], { primaryDomain: null }));
    expect(await screen.findByText(m.addDomainTitle)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: m.domain })).getByText(m.noDomain)).toBeInTheDocument();
  });

  it('says what happened and offers a retry when the dashboard fails', async () => {
    setup(new Error('down'));
    expect(await screen.findByText(m.failed)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: m.tryAgain })).toBeInTheDocument();
  });
});
