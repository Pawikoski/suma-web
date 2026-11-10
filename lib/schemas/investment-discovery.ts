import { z } from 'zod';

export const listingQuoteSchema = z.object({
  price: z.string().regex(/^\d+(\.\d+)?$/).refine(value => Number.isFinite(Number(value)) && Number(value) > 0),
  currency: z.string().regex(/^[A-Z]{3}$/), price_unit: z.string().min(1), as_of: z.string().datetime({ offset: true }).nullable(),
  fetched_at: z.string().datetime({ offset: true }), source: z.string().min(1), price_kind: z.string().min(1), freshness: z.string().min(1),
});
export const instrumentListingSchema = z.object({
  listing_id: z.string().uuid(), symbol: z.string().min(1), ticker: z.string(), exchange: z.string(),
  mic: z.string(), currency: z.string(), crypto_id: z.string().nullable(), quote: listingQuoteSchema.nullable(),
}).refine(listing => !listing.quote || !listing.currency || listing.quote.currency === listing.currency,
  { message: 'Quote currency does not match the listing' });
export const instrumentSearchPageSchema = z.object({
  query: z.string(), source: z.string(), partial: z.boolean(), warnings: z.array(z.string()),
  items: z.array(z.object({
    instrument_id: z.string().uuid(), name: z.string(), kind: z.enum(['EQUITY', 'ETF', 'CRYPTO', 'METAL']),
    isin: z.string().nullable(), match_reason: z.string(), listings: z.array(instrumentListingSchema),
  })),
});
export const listingQuotesPageSchema = z.object({ items: z.array(instrumentListingSchema), status: z.string() });
export type ListingQuote = z.infer<typeof listingQuoteSchema>;
