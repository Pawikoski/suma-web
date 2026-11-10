import { describe, expect, it } from 'vitest';
import { assetQuoteSchema } from './asset-quotes';

describe('portfolio quote contract', () => {
  it('retains the session date separately from the cache fetch timestamp', () => {
    const quote = { symbol: 'VWCE.DE', price: 167.42, currency: 'EUR', source: 'marketstack',
      price_kind: 'close', freshness: 'eod', as_of: '2026-11-09T00:00:00Z', fetched_at: '2026-11-10T18:58:00Z',
      listing_id: '617c9c94-f68d-4176-99f5-212aa97b50b5' };
    expect(assetQuoteSchema.parse(quote)).toEqual(quote);
  });
  it('reads a legacy quote without assigning it a session or source', () => {
    const parsed = assetQuoteSchema.parse({ symbol: 'AAPL', price: 10, currency: 'USD' });
    expect(parsed.as_of).toBeUndefined();
    expect(parsed.source).toBeUndefined();
  });
  it.each([0, -1, Infinity, NaN])('rejects unusable price %s', price => {
    expect(assetQuoteSchema.safeParse({ symbol: 'AAPL', price, currency: 'USD' }).success).toBe(false);
  });
});
