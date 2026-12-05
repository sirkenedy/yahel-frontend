import type { Page } from '@yahel/api-client';
import { describe, expect, it, vi } from 'vitest';
import { everyPage } from './queries';

const pageOf = (items: number[], page: number, nextPage: number | null): Page<number> => ({ items, meta: { page, limit: 2, total: 5, totalPages: 3, nextPage, previousPage: page > 1 ? page - 1 : null } });

describe('everyPage', () => {
  it('follows the next page until there is none', async () => {
    const load = vi.fn((page: number) => Promise.resolve(page === 1 ? pageOf([1, 2], 1, 2) : page === 2 ? pageOf([3, 4], 2, 3) : pageOf([5], 3, null)));
    await expect(everyPage(load)).resolves.toEqual([1, 2, 3, 4, 5]);
    expect(load.mock.calls.map(([page]) => page)).toEqual([1, 2, 3]);
  });
});
