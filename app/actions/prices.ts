'use server';
import { z } from 'zod';
import { fetchAssetQuotes, fetchInstrumentSuggestions, fetchListingQuotes, discoverInstrumentSuggestions, type InstrumentSuggestion } from '@/lib/api';
import { quoteKey, quoteKindFor } from '@/lib/investment-valuation';
import type { AssetQuote } from '@/lib/schemas/asset-quotes';

const inputSchema = z.object({
  holdings: z.array(z.object({
    symbol: z.string().trim().min(1).max(64),
    investmentType: z.enum(['STOCK', 'ETF', 'CRYPTO', 'PRECIOUS_METAL']),
  })).max(100),
  currency: z.string().trim().length(3),
});

export type HoldingQuotes = Record<string, Omit<AssetQuote, 'symbol'>>;

/**
 * Live quotes for the given holdings, keyed by `quoteKey`. Crypto and market symbols are asked
 * for in their own namespace (SUI or OP are also stock tickers). Failures yield fewer quotes,
 * never a fabricated price: the screen marks unpriced positions as unavailable.
 */
export async function fetchHoldingQuotesAction(input: unknown): Promise<HoldingQuotes> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return {};
  const { holdings, currency } = parsed.data;
  const result: HoldingQuotes = {};
  for (const kind of ['crypto', 'market'] as const) {
    const symbols = [...new Set(holdings.filter(h => quoteKindFor(h.investmentType) === kind).map(h => h.symbol.toUpperCase()))];
    if (symbols.length === 0) continue;
    try {
      for (const quote of await fetchAssetQuotes(symbols, kind, currency.toUpperCase())) {
        result[quoteKey(kind, quote.symbol)] = quote;
      }
    } catch {
      // keep what was fetched so far
    }
  }
  return result;
}

const searchSchema = z.object({
  query: z.string().trim().min(1).max(120),
  investmentType: z.enum(['STOCK', 'ETF', 'CRYPTO', 'PRECIOUS_METAL']),
});

/** Suggestions for the new-position form; metals have no provider search (the app lists futures tickers). */
export async function searchInstrumentsAction(input: unknown): Promise<InstrumentSuggestion[]> {
  const parsed = searchSchema.safeParse(input);
  if (!parsed.success || parsed.data.investmentType === 'PRECIOUS_METAL') return [];
  return fetchInstrumentSuggestions(parsed.data.query, parsed.data.investmentType === 'CRYPTO' ? 'crypto' : 'stock');
}

export async function discoverInstrumentsAction(input: unknown) {
  const parsed = searchSchema.extend({ query: z.string().trim().min(2).max(120) }).parse(input);
  return discoverInstrumentSuggestions(parsed.query, parsed.investmentType === 'CRYPTO' ? 'crypto' : 'stock');
}

export async function fetchListingQuotesAction(input: unknown) {
  const ids = z.array(z.string().uuid()).min(1).max(10).parse(input);
  return fetchListingQuotes(ids);
}

