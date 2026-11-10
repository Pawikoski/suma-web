import Decimal from 'decimal.js';
import type { SyncInvestmentHolding } from './api-types';

// Database totals have 38 digits. Keep intermediate division precise and round only
// at the wire boundary; unit prices are a legacy, eight-decimal approximation.
const Cost = Decimal.clone({ precision: 60, rounding: Decimal.ROUND_HALF_UP });
export function investmentUnitPrice(value: Decimal.Value): string {
  return new Cost(value).toFixed(8);
}
export function investmentTotal(quantity: Decimal.Value, unitPrice: Decimal.Value): string {
  return new Cost(quantity).mul(unitPrice).toFixed(18);
}
export function holdingCostCurrency(holding: SyncInvestmentHolding): string {
  return holding.original_cost_currency || holding.purchase_currency || holding.currency || '';
}
export function holdingCost(holding: SyncInvestmentHolding): Decimal | null {
  if (holding.cost_basis_known === false) return null;
  return holding.original_cost_total != null
    ? new Cost(holding.original_cost_total)
    : new Cost(holding.quantity).mul(holding.unit_price);
}

/** The added cash flow does not reveal the cost of pre-existing, unknown units. */
export function costAfterTrade(holding: SyncInvestmentHolding, type: 'BUY' | 'SELL', quantity: number, unitPrice: number, currency: string) {
  const nextQuantity = new Cost(holding.quantity)[type === 'BUY' ? 'plus' : 'minus'](quantity);
  const previous = holdingCost(holding);
  if (type === 'BUY' && holding.quantity > 0 && previous !== null && holdingCostCurrency(holding) !== currency) {
    throw new Error('Koszt pozycji i operacja są w różnych walutach. Uzupełnij koszt w walucie rozliczenia przed dokupieniem.');
  }
  const known = previous !== null || (type === 'BUY' && holding.quantity === 0);
  const total = !known ? null : type === 'BUY'
    ? (holding.quantity === 0 ? new Cost(0) : previous!).plus(new Cost(quantity).mul(unitPrice))
    : new Cost(previous!).mul(nextQuantity).div(holding.quantity);
  const costCurrency = type === 'BUY' && holding.quantity === 0 ? currency : holdingCostCurrency(holding);
  return {
    quantity: nextQuantity.toNumber(),
    unit_price: total !== null && nextQuantity.gt(0) ? total.div(nextQuantity).toFixed(8) : '0.00000000',
    cost_basis_known: known,
    original_cost_total: total?.toFixed(18) ?? null,
    original_cost_currency: known ? costCurrency : null,
    purchase_currency: costCurrency || currency,
  };
}
