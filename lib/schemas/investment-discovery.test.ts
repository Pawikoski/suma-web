import { describe, expect, it } from 'vitest';
import { instrumentSearchPageSchema, listingQuoteSchema } from './investment-discovery';

const quote = { price: '167.42000000', currency: 'EUR', price_unit: 'EUR', as_of: '2026-11-09T00:00:00+00:00',
  fetched_at: '2026-11-10T18:50:00Z', source: 'marketstack', price_kind: 'close', freshness: 'eod' };
const listing = { listing_id: '617c9c94-f68d-4176-99f5-212aa97b50b5', symbol: 'VWCE.DE', ticker: 'VWCE',
  exchange: 'Xetra', mic: 'XETR', currency: 'EUR', crypto_id: null, quote };
const page = { query: 'VWCE', source: 'catalog', partial: false, warnings: [], items: [{
  instrument_id: '814e8e2b-8d8b-42a5-8b51-9087a59b9181', name: 'Vanguard All-World', kind: 'ETF',
  isin: 'IE00BK5BQT80', match_reason: 'ticker', listings: [listing],
}] };

describe('investment discovery boundary', () => {
  it('preserves decimal text and exchange/session identity', () => {
    const parsed = instrumentSearchPageSchema.parse(page);
    expect(parsed.items[0].listings[0].quote).toEqual(quote);
    expect(parsed.items[0].listings[0].mic).toBe('XETR');
  });
  it.each(['0', '-1', 'NaN', 'Infinity', '0xff', '1e300', ' '])('rejects invalid price %s', price => {
    expect(listingQuoteSchema.safeParse({ ...quote, price }).success).toBe(false);
  });
  it('accepts a selectable listing without a price', () => {
    const input = structuredClone(page);
    Object.assign(input.items[0].listings[0], { quote: null });
    expect(instrumentSearchPageSchema.safeParse(input).success).toBe(true);
  });
  it('rejects a price in another currency and a missing session timezone', () => {
    const input = structuredClone(page);
    input.items[0].listings[0].quote.currency = 'USD';
    expect(instrumentSearchPageSchema.safeParse(input).success).toBe(false);
    expect(listingQuoteSchema.safeParse({ ...quote, as_of: '2026-11-09' }).success).toBe(false);
  });
});
