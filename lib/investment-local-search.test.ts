import { beforeEach, expect, it } from 'vitest';
import { emptySearchCache, filterLocalInstruments, ownedInstruments, readSearchCache, updateSearchCache, writeSearchCache } from './investment-local-search';
import type { InvestmentHolding } from './data';

const item = { instrumentId:'11111111-1111-4111-8111-111111111111', listingId:'22222222-2222-4222-8222-222222222222',
  symbol:'VWCE.DE', name:'Vanguard All-World Acc', exchange:'Xetra', currency:'EUR', type:'ETF', isin:'IE00BK5BQT80',
  quote:{ price:'167.42', currency:'EUR', price_unit:'EUR', as_of:'2026-11-09T00:00:00Z', fetched_at:'2026-11-10T00:00:00Z', source:'marketstack', price_kind:'close', freshness:'eod' } };
beforeEach(() => localStorage.clear());

it('isolates profiles, whitelists public metadata and recovers corrupt or oversized storage', () => {
  const cache = updateSearchCache(emptySearchCache(), [{...item, quantity:999, accountName:'PRIVATE'} as typeof item], true);
  writeSearchCache('one', cache);
  expect(readSearchCache('two').recent).toEqual([]);
  expect(readSearchCache('one').recent[0].symbol).toBe('VWCE.DE');
  expect(localStorage.getItem('suma:investment-search:v1:one')).not.toMatch(/quantity|PRIVATE/);
  localStorage.setItem('suma:investment-search:v1:one', '{');
  expect(readSearchCache('one')).toEqual(emptySearchCache());
  localStorage.setItem('suma:investment-search:v1:one', 'x'.repeat(256001));
  expect(readSearchCache('one')).toEqual(emptySearchCache());
});

it('bounds recent choices and catalog; preserves newest choice order and rejects unconfirmed identities', () => {
  const items = Array.from({length:70}, (_,i) => ({...item, listingId:`22222222-2222-4222-8222-${String(i).padStart(12,'0')}`}));
  let cache = updateSearchCache(emptySearchCache(),items,true);
  expect(cache.recent).toHaveLength(12); expect(cache.catalog).toHaveLength(60);
  cache = updateSearchCache(cache,[items[5],items[1]],true);
  expect(cache.recent.slice(0,2).map(row=>row.listingId)).toEqual([items[5].listingId,items[1].listingId]);
  expect(updateSearchCache(emptySearchCache(),[{...item, listingId:undefined}],true).recent).toEqual([]);
  expect(updateSearchCache(emptySearchCache(),[{...item, quote:{...item.quote,currency:'PLN'}}],true).recent).toEqual([]);
});

it('filters by identity/name and type, keeps distinct listings, and uses the latest saved price', () => {
  const newer = {...item,quote:{...item.quote,price:'168',as_of:'2026-11-10T00:00:00Z'}};
  const equity = {...item,listingId:'stock',symbol:'VWCE',type:'EQUITY',name:'Other company'};
  expect(filterLocalInstruments([item,equity,newer],'VWCE','ALL').map(row=>row.symbol)).toEqual(['VWCE','VWCE.DE']);
  expect(filterLocalInstruments([item,equity,newer],'IE00BK5BQT80','ETF')).toEqual([newer]);
  expect(filterLocalInstruments([item],'AAPL','ALL')).toEqual([]);
  expect(filterLocalInstruments([item],'','CRYPTO')).toEqual([]);
});

it('never turns purchase cost or an incompatible quote into a current price or confirmed identity', () => {
  const holding = { id:'h1',symbol:'VWCE.DE',name:'Vanguard',investmentType:'ETF',quantity:2,unitPrice:100,currency:'PLN',purchaseCurrency:'EUR' } as InvestmentHolding;
  const legacy = ownedInstruments([holding],{})[0];
  expect(legacy.listingId).toBeUndefined(); expect(legacy.quote).toBeUndefined();
  expect(legacy.currency).toBe(''); expect(legacy.matchReason).toBe('local_unconfirmed');
  const quotes = {'market:VWCE.DE':{price:167,currency:'EUR',fetched_at:'2026-11-10T00:00:00Z',as_of:'2026-11-09T00:00:00Z',listing_id:item.listingId}};
  expect(ownedInstruments([holding],quotes)[0].quote?.price).toBe('167');
  expect(ownedInstruments([{...holding,quoteCurrency:'PLN'}],quotes)[0].quote).toBeUndefined();
  expect(ownedInstruments([{...holding,listingId:'another'}],quotes)[0].quote).toBeUndefined();
});
