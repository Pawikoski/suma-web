import { describe, expect, it } from 'vitest';
import { costAfterTrade, investmentTotal } from './investment-cost';
import type { SyncInvestmentHolding } from './api-types';

const holding = { quantity: 3, unit_price: '0.33333333', original_cost_total: '1.000000000000000001', original_cost_currency: 'EUR', purchase_currency: 'EUR', currency: 'PLN', cost_basis_known: true } as SyncInvestmentHolding;

describe('original investment cost', () => {
  it('retains exact source totals when adding and removes proportional cost on sale', () => {
    expect(costAfterTrade(holding, 'BUY', 1, 0.1, 'EUR')).toMatchObject({ quantity: 4, original_cost_total: '1.100000000000000001', unit_price: '0.27500000' });
    expect(costAfterTrade(holding, 'SELL', 1, 100, 'PLN')).toMatchObject({ quantity: 2, original_cost_total: '0.666666666666666667', original_cost_currency: 'EUR' });
    expect(investmentTotal(3, 0.1)).toBe('0.300000000000000000');
  });
  it('does not mix currencies or infer missing historical cost from a new purchase', () => {
    expect(() => costAfterTrade(holding, 'BUY', 1, 10, 'PLN')).toThrow('różnych walutach');
    expect(costAfterTrade({ ...holding, cost_basis_known: false, original_cost_total: null }, 'BUY', 1, 10, 'PLN')).toMatchObject({ quantity: 4, cost_basis_known: false, original_cost_total: null, unit_price: '0.00000000' });
  });
  it('clears closed cost and starts a new basis when buying into a closed position', () => {
    expect(costAfterTrade(holding, 'SELL', 3, 100, 'PLN')).toMatchObject({ quantity: 0, original_cost_total: '0.000000000000000000', cost_basis_known: true });
    expect(costAfterTrade({ ...holding, quantity: 0, cost_basis_known: false }, 'BUY', 2, 10, 'PLN')).toMatchObject({ quantity: 2, original_cost_total: '20.000000000000000000', original_cost_currency: 'PLN', cost_basis_known: true });
  });
});
