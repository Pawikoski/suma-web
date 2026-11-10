import { z } from 'zod';

/** Additive metadata: older API responses remain readable without invented timestamps. */
export const assetQuoteSchema = z.object({
  symbol: z.string().min(1),
  price: z.number().finite().positive(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  fetched_at: z.string().datetime({ offset: true }).optional(),
  as_of: z.string().datetime({ offset: true }).nullable().optional(),
  source: z.string().nullable().optional(),
  price_kind: z.string().nullable().optional(),
  freshness: z.string().nullable().optional(),
  listing_id: z.string().uuid().nullable().optional(),
});
export type AssetQuote = z.infer<typeof assetQuoteSchema>;
