import { expect } from '@playwright/test';
import type { Page, Request } from '@playwright/test';

const isApi = (url: string) => new URL(url).pathname.startsWith('/api/');
/** A request as the guard names it: its method, path and query, whatever host the API is on. */
const nameOf = (request: Request) => {
  const url = new URL(request.url());
  return `${request.method()} ${url.pathname}${url.search}`;
};

export interface ApiRequests {
  /** Every API request sent since the last `reset`, in order, as `METHOD /path?query`. */
  sent: () => string[];
  /** The reads (`GET`) sent since the last `reset`. */
  reads: () => string[];
  /** Starts counting again, as at a new step: what came before no longer counts. */
  reset: () => void;
  /** Waits until the page has sent nothing for a while, so a late or repeated request is counted too. */
  settle: () => Promise<void>;
  /**
   * Fails if any request (a read, or a change such as a double submit) was sent more than once, or any request failed or
   * was cancelled, since the last `reset`. Reset between actions: each counts on its own.
   */
  expectEachOnce: (step: string) => void;
}

/**
 * Counts the API requests a page sends, so a test can say each one happens once per page load or action: no cancelled
 * duplicates (StrictMode's remount in development) and no needless refetches. Start it before the first navigation.
 */
export function countApiRequests(page: Page): ApiRequests {
  let sent: string[] = [];
  let failed: string[] = [];
  page.on('request', (request) => {
    if (isApi(request.url())) sent.push(nameOf(request));
  });
  page.on('requestfailed', (request) => {
    if (isApi(request.url())) failed.push(`${nameOf(request)} (${request.failure()?.errorText ?? 'failed'})`);
  });
  const reads = () => sent.filter((name) => name.startsWith('GET '));
  return {
    sent: () => [...sent],
    reads,
    reset: () => {
      sent = [];
      failed = [];
    },
    settle: async () => {
      await page.waitForLoadState('networkidle');
      // StrictMode's remount in development, or a refetch a change starts, comes just after the first quiet moment.
      await page.waitForTimeout(300);
      await page.waitForLoadState('networkidle');
    },
    expectEachOnce: (step) => {
      const repeated = [...new Set(sent.filter((name, index, all) => all.indexOf(name) !== index))];
      expect(failed, `${step}: API requests cancelled or failed`).toEqual([]);
      expect(repeated, `${step}: API requests sent more than once`).toEqual([]);
    },
  };
}
