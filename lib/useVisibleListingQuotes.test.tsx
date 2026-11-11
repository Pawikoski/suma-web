import { useRef } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { InstrumentSuggestion } from '@/lib/api';
import { fetchListingQuotesAction } from '@/app/actions/prices';
import { useVisibleListingQuotes } from './useVisibleListingQuotes';

vi.mock('@/app/actions/prices', () => ({ fetchListingQuotesAction: vi.fn() }));
const fetchQuotes = vi.mocked(fetchListingQuotesAction);
let notify: IntersectionObserverCallback;
const disconnect = vi.fn();
const items: InstrumentSuggestion[] = Array.from({ length: 25 }, (_, i) => ({
  listingId: `L${i + 1}`, name: 'Fund', symbol: `T${i + 1}`, exchange: 'XETRA', currency: 'EUR', type: 'ETF',
  quote: { price: '41', currency: 'EUR', price_unit: 'EUR', as_of: '2026-11-09T00:00:00Z',
    fetched_at: '2026-11-10T00:00:00Z', source: 'marketstack', price_kind: 'close', freshness: 'stale' },
}));
function response(ids: string[]) {
  return { status: 'refreshed', items: ids.map(id => ({ listing_id: id, symbol: 'T', ticker: 'T', exchange: 'XETRA',
    mic: 'XETR', currency: 'EUR', crypto_id: null, quote: { ...items[0].quote!, price: '42' } })) };
}
function Harness({ data = items, enabled = true }: { data?: InstrumentSuggestion[]; enabled?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const result = useVisibleListingQuotes(data, enabled, root);
  return <div ref={root}>{data.map(item => <div key={item.listingId} data-listing-id={item.listingId}>
    <span data-testid={item.listingId}>{result.quotes[item.listingId!]?.price ?? item.quote?.price}</span>
    {result.loading.has(item.listingId!) && <span>Loading {item.listingId}</span>}
    {result.failed.has(item.listingId!) && <button onClick={() => result.retry(item.listingId!)}>Retry {item.listingId}</button>}
  </div>)}</div>;
}
function visibility(ids: string[], visible = true) {
  act(() => notify(ids.map(id => ({ target: document.querySelector(`[data-listing-id="${id}"]`)!,
    isIntersecting: visible, intersectionRatio: visible ? 1 : 0 })) as IntersectionObserverEntry[], {} as IntersectionObserver));
}
async function advance(ms = 500) { await act(() => vi.advanceTimersByTimeAsync(ms)); }
beforeEach(() => {
  vi.useFakeTimers();
  fetchQuotes.mockReset().mockImplementation(async ids => response(ids as string[]));
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) { notify = callback; }
    observe = vi.fn();
    disconnect = disconnect;
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it('fetches only stable visible rows, batches at most ten, and reaches later listings without repeats', async () => {
  render(<Harness />);
  await advance();
  expect(fetchQuotes).not.toHaveBeenCalled();
  visibility(items.slice(0, 21).map(item => item.listingId!));
  visibility(['L21'], false);
  await advance();
  expect(fetchQuotes.mock.calls.map(call => call[0])).toEqual([
    items.slice(0, 10).map(item => item.listingId), items.slice(10, 20).map(item => item.listingId),
  ]);
  visibility(['L1'], false);
  visibility(['L1', 'L25']);
  await advance();
  expect(fetchQuotes).toHaveBeenCalledTimes(3);
  expect(fetchQuotes).toHaveBeenLastCalledWith(['L25']);
  expect(screen.getByTestId('L25')).toHaveTextContent('42');
});

it('preserves a cached price through failure and retries only by explicit action', async () => {
  fetchQuotes.mockRejectedValueOnce(new Error('offline'));
  render(<Harness />);
  visibility(['L1']);
  await advance();
  expect(screen.getByTestId('L1')).toHaveTextContent('41');
  visibility(['L1'], false);
  visibility(['L1']);
  await advance();
  expect(fetchQuotes).toHaveBeenCalledTimes(1);
  act(() => { const retry = screen.getByText('Retry L1'); retry.click(); retry.click(); });
  await advance();
  expect(fetchQuotes).toHaveBeenCalledTimes(2);
  expect(screen.getByTestId('L1')).toHaveTextContent('42');
  expect(screen.queryByText('Retry L1')).not.toBeInTheDocument();
});

it('ignores late responses from a replaced result set and suppresses quotes during discovery', async () => {
  let resolve!: (page: ReturnType<typeof response>) => void;
  fetchQuotes.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const view = render(<Harness key="old" />);
  visibility(['L1']);
  await advance();
  expect(screen.getByText('Loading L1')).toBeInTheDocument();
  view.rerender(<Harness key="new" enabled={false} />);
  await act(async () => resolve(response(['L1'])));
  await advance();
  expect(screen.getByTestId('L1')).toHaveTextContent('41');
  expect(screen.queryByText('Loading L1')).not.toBeInTheDocument();
  expect(fetchQuotes).toHaveBeenCalledTimes(1);
});

it('offers retry for a missing quote response or provider outage without replacing the cache', async () => {
  fetchQuotes.mockResolvedValueOnce({ status: 'budget_exhausted', items: [] });
  render(<Harness />);
  visibility(['L1']);
  await advance();
  expect(screen.getByText('Retry L1')).toBeInTheDocument();
  expect(screen.getByTestId('L1')).toHaveTextContent('41');
});
