import { describe, expect, it } from 'vitest';
import { syncInvestmentHoldingSchema, syncInvestmentTransactionSchema } from './sync';
const base = { id: 'snapshot', updated_at: '2026-11-10T10:00:00Z', version: 1, currency: 'EUR', quantity: 3, unit_price: '0', cost_basis_known: false };
const position = { ...base, account_id: 'account', symbol: 'VWCE.DE', name: 'Vanguard', investment_type: 'ETF', purchase_currency: 'EUR', snapshot_as_of: '2026-11-09' };
const opening = { ...base, type: 'OPENING_BALANCE', holding_id: 'snapshot', date: base.updated_at, import_operation_id: 'bc91f0b6-47c4-47d3-baa8-31a9039c7036', source_fingerprint: 'a'.repeat(64) };
describe('snapshot sync boundary', () => {
  it('accepts unknown cost and a zero-position opening while preserving decimal source data', () => {
    expect(syncInvestmentHoldingSchema.parse(position).cost_basis_known).toBe(false);
    expect(syncInvestmentTransactionSchema.parse({ ...opening, quantity: 0 }).quantity).toBe(0);
    const cost = '12345678901234567890.123456789012345678';
    expect(syncInvestmentHoldingSchema.parse({ ...position, cost_basis_known: true, original_cost_total: cost, original_cost_currency: 'EUR' }).original_cost_total).toBe(cost);
  });
  it('rejects inconsistent costs, malformed dates and ordinary zero-price trades', () => {
    for (const patch of [{ original_cost_total: '1', original_cost_currency: 'EUR' }, { unit_price: '1' }, { unit_price: 'NaN' }, { snapshot_as_of: '2026-02-30' }]) {
      expect(syncInvestmentHoldingSchema.safeParse({ ...position, ...patch }).success).toBe(false);
    }
    expect(syncInvestmentTransactionSchema.safeParse({ ...opening, type: 'BUY' }).success).toBe(false);
    expect(syncInvestmentTransactionSchema.safeParse({ ...opening, import_operation_id: null }).success).toBe(false);
  });
  it('keeps original cost and verified cash settlement as separate decimal amounts', () => {
    const trade = { ...opening, type: 'BUY', cost_basis_known: true, unit_price: '100',
      original_cost_total: '300.123456789012345678', original_cost_currency: 'EUR',
      cash_amount: '1290.530000000000000001', cash_currency: 'PLN' };
    expect(syncInvestmentTransactionSchema.parse(trade)).toMatchObject({
      original_cost_total: trade.original_cost_total, original_cost_currency: 'EUR',
      cash_amount: trade.cash_amount, cash_currency: 'PLN' });
    for (const patch of [{ cash_amount: null }, { cash_currency: null }, { cash_amount: '-1' }, { type: 'OPENING_BALANCE' }]) {
      expect(syncInvestmentTransactionSchema.safeParse({ ...trade, ...patch }).success).toBe(false);
    }
  });
});
