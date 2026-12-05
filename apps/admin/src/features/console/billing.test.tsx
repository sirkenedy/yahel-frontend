import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { ApiError } from '@yahel/api-client';
import type { BillingSummary } from '@yahel/api-client';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { trialOf, useConsoleBilling } from './billing';
import { BillingPage } from './billing-page';
import { ConsoleMenuFooter } from './console-frame';
import { consoleMessages, plannedPages, subscribeMessages } from './messages';
import { SubscribePage } from './subscribe-page';

const billing = (over: Partial<BillingSummary> = {}): BillingSummary => ({
  id: 'b-1',
  plan: 'free',
  seats: { used: 4, limit: 10 },
  status: 'trialing',
  trial: { plan: 'business', convertedAt: null, daysLeft: 14, ended: false, endsAt: '2026-12-12T12:00:00Z', startedAt: '2026-11-28T12:00:00Z' },
  ...over,
});
const ended = billing({ status: 'trial_ended', trial: { plan: 'business', convertedAt: null, daysLeft: 0, ended: true, endsAt: '2026-11-30T12:00:00Z', startedAt: '2026-11-16T12:00:00Z' } });
const none = billing({ status: 'none', trial: { plan: null, convertedAt: null, daysLeft: null, ended: false, endsAt: null, startedAt: null } });
const refusal = () => new ApiError({ status: 402, code: 'SUBSCRIPTION_REQUIRED', message: 'no' });

const sessionFor = (summary: BillingSummary) => ({ admin: { tenants: { get: vi.fn(async () => ({ _id: 't-1', displayName: 'Northwind Studio', billing: summary })) } } }) as never;
const clientAndWrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
};
const links = { feedbackUrl: null, privacyUrl: null, termsUrl: null, billingTermsUrl: null };

describe('trialOf', () => {
  it('reports days left during the trial, that it ended after, and nothing otherwise', () => {
    expect(trialOf(billing(), '/b')).toEqual({ daysLeft: 14, ended: false, href: '/b' });
    expect(trialOf(ended, '/b')).toEqual({ daysLeft: 0, ended: true, href: '/b' });
    expect(trialOf(billing({ status: 'active' }), '/b')).toBeNull();
    expect(trialOf(none, '/b')).toBeNull();
    expect(trialOf(undefined, '/b')).toBeNull();
  });
});

describe('useConsoleBilling', () => {
  it('passes the trial on and lets the console through while the trial runs', async () => {
    const { wrapper } = clientAndWrapper();
    const { result } = renderHook(() => useConsoleBilling(sessionFor(billing()), 't-1', '/u/0/billing'), { wrapper });
    await waitFor(() => expect(result.current.trial).toEqual({ daysLeft: 14, ended: false, href: '/u/0/billing' }));
    expect(result.current.subscriptionRequired).toBe(false);
  });

  it('asks for the trial when the workspace has no subscription', async () => {
    const { wrapper } = clientAndWrapper();
    const { result } = renderHook(() => useConsoleBilling(sessionFor(none), 't-1', '/u/0/billing'), { wrapper });
    await waitFor(() => expect(result.current.subscriptionRequired).toBe(true));
    expect(result.current.trial).toBeNull();
  });

  it('asks for the trial when any admin call of this workspace is refused with 402, without refetching anything', async () => {
    const { client, wrapper } = clientAndWrapper();
    const session = sessionFor(billing());
    const dashboard = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      throw refusal();
    });
    const { result } = renderHook(
      () => {
        useQuery({ queryKey: ['workspace', 't-1', 'dashboard'], queryFn: dashboard });
        return useConsoleBilling(session, 't-1', '/u/0/billing');
      },
      { wrapper },
    );
    await waitFor(() => expect(result.current.trial).not.toBeNull());
    await waitFor(() => expect(result.current.subscriptionRequired).toBe(true));
    expect(dashboard).toHaveBeenCalledTimes(1);
    expect(client.getQueryState(['workspace', 't-1', 'details'])?.fetchStatus).toBe('idle');
  });

  it('ignores another workspace’s refusals and other failures', async () => {
    const { client, wrapper } = clientAndWrapper();
    const { result } = renderHook(() => useConsoleBilling(sessionFor(billing()), 't-1', '/u/0/billing'), { wrapper });
    await waitFor(() => expect(result.current.trial).not.toBeNull());
    await act(async () => {
      await client.prefetchQuery({ queryKey: ['users', 't-2', 'members'], queryFn: () => Promise.reject(refusal()) });
      await client.prefetchQuery({ queryKey: ['users', 't-1', 'members'], queryFn: () => Promise.reject(new ApiError({ status: 500, code: 'X', message: 'x' })) });
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(result.current.subscriptionRequired).toBe(false);
  });

  it('takes a refusal older than the latest workspace read as past', async () => {
    const { client, wrapper } = clientAndWrapper();
    const { result } = renderHook(() => useConsoleBilling(sessionFor(billing()), 't-1', '/u/0/billing'), { wrapper });
    await waitFor(() => expect(result.current.trial).not.toBeNull());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2));
      await client.prefetchQuery({ queryKey: ['users', 't-1', 'members'], queryFn: () => Promise.reject(refusal()) });
    });
    await waitFor(() => expect(result.current.subscriptionRequired).toBe(true));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2));
      await client.refetchQueries({ queryKey: ['workspace', 't-1', 'details'] });
    });
    await waitFor(() => expect(result.current.subscriptionRequired).toBe(false));
  });

  it('keeps a refusal that arrived while the workspace was still being read', async () => {
    const { client, wrapper } = clientAndWrapper();
    const session = { admin: { tenants: { get: vi.fn(() => new Promise((resolve) => setTimeout(() => resolve({ _id: 't-1', billing: billing() }), 40))) } } } as never;
    const { result } = renderHook(() => useConsoleBilling(session, 't-1', '/u/0/billing'), { wrapper });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      await client.prefetchQuery({ queryKey: ['workspace', 't-1', 'dashboard'], queryFn: () => Promise.reject(refusal()) });
    });
    await waitFor(() => expect(result.current.trial).not.toBeNull());
    expect(result.current.subscriptionRequired).toBe(true);
  });

  it('lets the console through once the workspace, read as it opens, says the trial has started after an earlier 402', async () => {
    const { client, wrapper } = clientAndWrapper();
    await client.prefetchQuery({ queryKey: ['workspace', 't-1', 'domains'], queryFn: () => Promise.reject(refusal()) });
    await new Promise((resolve) => setTimeout(resolve, 2));
    const { result } = renderHook(() => useConsoleBilling(sessionFor(billing()), 't-1', '/u/0/billing'), { wrapper });
    await waitFor(() => expect(result.current.trial).not.toBeNull());
    expect(result.current.subscriptionRequired).toBe(false);
  });

  it('ignores an admin change refused before this workspace’s console opened', async () => {
    const { client, wrapper } = clientAndWrapper();
    await client
      .getMutationCache()
      .build(client, { mutationFn: () => Promise.reject(refusal()) })
      .execute(undefined)
      .catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 2));
    const { result } = renderHook(() => useConsoleBilling(sessionFor(billing()), 't-2', '/u/0/billing'), { wrapper });
    await waitFor(() => expect(result.current.trial).not.toBeNull());
    expect(result.current.subscriptionRequired).toBe(false);
  });

  it('asks for the trial when an admin change is refused with 402', async () => {
    const { client, wrapper } = clientAndWrapper();
    const { result } = renderHook(() => useConsoleBilling(sessionFor(billing()), 't-1', '/u/0/billing'), { wrapper });
    await waitFor(() => expect(result.current.trial).not.toBeNull());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2));
      await client
        .getMutationCache()
        .build(client, { mutationFn: () => Promise.reject(refusal()) })
        .execute(undefined)
        .catch(() => undefined);
    });
    expect(result.current.subscriptionRequired).toBe(true);
  });
});

describe('ConsoleMenuFooter', () => {
  it('shows Upgrade with the days the trial has left', () => {
    render(<ConsoleMenuFooter links={links} trial={{ daysLeft: 14, ended: false, href: '/u/0/billing' }} />);
    const upgrade = screen.getByRole('link', { name: /Upgrade/ });
    expect(upgrade).toHaveAttribute('href', '/u/0/billing');
    expect(upgrade).toHaveTextContent('Free trial · 14 days left');
  });

  it('says one day, and that the trial ended', () => {
    const { rerender } = render(<ConsoleMenuFooter links={links} trial={{ daysLeft: 1, ended: false, href: '/b' }} />);
    expect(screen.getByRole('link', { name: /Upgrade/ })).toHaveTextContent('Free trial · 1 day left');
    rerender(<ConsoleMenuFooter links={links} trial={{ daysLeft: 0, ended: true, href: '/b' }} />);
    expect(screen.getByRole('link', { name: /Upgrade/ })).toHaveTextContent(consoleMessages.trialEnded);
  });

  it('has no Upgrade without a trial', () => {
    render(<ConsoleMenuFooter links={links} trial={null} />);
    expect(screen.queryByRole('link', { name: /Upgrade/ })).not.toBeInTheDocument();
    expect(screen.getByText(consoleMessages.feedback)).toBeInTheDocument();
  });
});

describe('SubscribePage', () => {
  it('asks for the free trial on the Billing layout, with the button off and its reason', () => {
    render(<SubscribePage slot="0" organisation="Northwind Studio" />);
    expect(screen.getByRole('heading', { level: 1, name: subscribeMessages.title })).toBeInTheDocument();
    expect(screen.getByText(subscribeMessages.heading, { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText(subscribeMessages.body('Northwind Studio'))).toBeInTheDocument();
    const start = screen.getByRole('button', { name: subscribeMessages.action });
    expect(start).toBeDisabled();
    expect(start).toHaveAccessibleDescription(subscribeMessages.actionWhy);
  });
});

describe('BillingPage', () => {
  it('says when the trial runs until', async () => {
    const { wrapper } = clientAndWrapper();
    render(<BillingPage session={sessionFor(billing())} tenantId="t-1" slot="0" />, { wrapper });
    expect(await screen.findByText(new RegExp(`${plannedPages.billing.body} Your free trial runs until .*2026\\.`))).toBeInTheDocument();
  });

  it('says when the trial ended', async () => {
    const { wrapper } = clientAndWrapper();
    render(<BillingPage session={sessionFor(ended)} tenantId="t-1" slot="0" />, { wrapper });
    expect(await screen.findByText(/Your free trial ended on .*2026\./)).toBeInTheDocument();
  });
});
