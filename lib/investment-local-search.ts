import { z } from 'zod';
import type { InstrumentSuggestion } from '@/lib/api';
import type { InvestmentHolding } from '@/lib/data';
import type { HoldingQuotes } from '@/app/actions/prices';
import { listingQuoteSchema } from '@/lib/schemas/investment-discovery';
import { quoteKey, quoteKindFor } from '@/lib/investment-valuation';

export type InvestmentSearchKind = 'ALL' | 'STOCK' | 'ETF' | 'CRYPTO';
export const catalogKind = (kind: InvestmentSearchKind) => ({ ALL: '', STOCK: 'EQUITY', ETF: 'ETF', CRYPTO: 'CRYPTO' } as const)[kind];
const itemSchema = z.object({
  instrumentId: z.string().uuid(), listingId: z.string().uuid(),
  symbol: z.string().min(1).max(64), name: z.string().min(1).max(255),
  exchange: z.string().max(100), currency: z.string().max(12), type: z.enum(['EQUITY','STOCK','ETF','CRYPTO','METAL']),
  isin: z.string().max(12).nullable().optional(), mic: z.string().max(4).optional(),
  cryptoId: z.string().max(255).nullable().optional(), quote: listingQuoteSchema.nullable().optional(),
}).refine(item => !item.quote || !item.currency || item.quote.currency === item.currency);
const cacheSchema = z.object({ version: z.literal(1), recent: z.array(itemSchema).max(12), catalog: z.array(itemSchema).max(60) });
export type LocalSearchCache = z.infer<typeof cacheSchema>;
export const emptySearchCache = (): LocalSearchCache => ({ version: 1, recent: [], catalog: [] });
const storageKey = (userId: string) => `suma:investment-search:v1:${userId}`;
export function readSearchCache(userId?: string | null): LocalSearchCache {
  if (!userId || typeof window === 'undefined') return emptySearchCache();
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw || raw.length > 256_000) return emptySearchCache();
    return cacheSchema.parse(JSON.parse(raw));
  } catch { return emptySearchCache(); }
}
export function updateSearchCache(cache: LocalSearchCache, items: InstrumentSuggestion[], recent = false): LocalSearchCache {
  // Whitelist public instrument metadata. Never serialize holdings, costs, account names or queries.
  const valid = items.flatMap(item => { const parsed = itemSchema.safeParse(item); return parsed.success ? [parsed.data] : []; });
  const unique = (rows: typeof valid, limit: number) => {
    const seen = new Set<string>();
    return rows.filter(row => { if (seen.has(row.listingId)) return false; seen.add(row.listingId); return true; }).slice(0, limit);
  };
  return { version: 1, recent: recent ? unique([...valid, ...cache.recent], 12) : cache.recent,
    catalog: unique([...valid, ...cache.catalog], 60) };
}
export function writeSearchCache(userId: string | null | undefined, cache: LocalSearchCache) {
  if (!userId) return;
  try { window.localStorage.setItem(storageKey(userId), JSON.stringify(cache)); } catch { /* Blocked/full storage keeps in-memory results usable. */ }
}
const normalized = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
export function filterLocalInstruments(items: InstrumentSuggestion[], query: string, kind: InvestmentSearchKind) {
  const q = normalized(query);
  const ranked = items.map((item, order) => {
    const symbol = normalized(item.symbol), name = normalized(item.name);
    const rank = !q ? 0 : normalized(item.isin ?? '') === q ? 0 : symbol === q ? 1 : symbol.startsWith(q) ? 2 : name.startsWith(q) ? 3 : name.includes(q) ? 4 : 99;
    return { item, order, rank };
  }).filter(({item, rank}) => rank < 99 && (kind === 'ALL' || item.type === catalogKind(kind) || item.type === kind))
    .sort((a,b) => a.rank-b.rank || a.order-b.order);
  const results = new Map<string, InstrumentSuggestion>();
  for (const {item} of ranked) {
    const id = item.listingId ?? `${item.type}:${item.symbol}:${item.exchange}`;
    const first = results.get(id);
    const stamp = (value?: InstrumentSuggestion['quote']) => Date.parse(value?.as_of ?? value?.fetched_at ?? '') || 0;
    if (!first) results.set(id, item);
    else if (item.quote && stamp(item.quote) > stamp(first.quote)) results.set(id, { ...first, quote: item.quote });
  }
  return [...results.values()];
}
export function ownedInstruments(holdings: InvestmentHolding[], quotes: HoldingQuotes): InstrumentSuggestion[] {
  return holdings.filter(item => item.quantity > 0 && !item.deletedAt).map(item => {
    const saved = quotes[quoteKey(quoteKindFor(item.investmentType), item.symbol)];
    const matching = saved && (!saved.listing_id || !item.listingId || saved.listing_id === item.listingId)
      && (!item.quoteCurrency || item.quoteCurrency === saved.currency) ? saved : undefined;
    const quote = matching && matching.fetched_at && matching.price > 0 && Number.isFinite(matching.price)
      ? { price: String(matching.price), currency: matching.currency, price_unit: matching.currency,
        as_of: matching.as_of ?? null, fetched_at: matching.fetched_at, source: matching.source ?? 'unknown',
        price_kind: matching.price_kind ?? 'unknown', freshness: matching.freshness ?? 'unknown' } : undefined;
    return { symbol:item.symbol, name:item.name, type:item.investmentType === 'STOCK' ? 'EQUITY' : item.investmentType === 'PRECIOUS_METAL' ? 'METAL' : item.investmentType,
      listingId:item.listingId ?? undefined, instrumentId:item.instrumentId ?? undefined, isin:item.isin,
      mic:item.mic ?? undefined, cryptoId:item.cryptoId, exchange:item.mic ?? '',
      currency:item.quoteCurrency ?? quote?.currency ?? '', quote,
      matchReason:item.listingId && item.instrumentId ? 'owned' : 'local_unconfirmed' };
  });
}
