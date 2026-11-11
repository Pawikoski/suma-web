import type { InvestmentHolding, InvestmentType } from '@/lib/data';
import type { FxRates } from '@/lib/fx';

export type QuoteKind = 'market' | 'crypto';

export function quoteKindFor(type: InvestmentType): QuoteKind {
  return type === 'CRYPTO' ? 'crypto' : 'market';
}

export function quoteKey(kind: QuoteKind, symbol: string): string {
  return `${kind}:${symbol.trim().toUpperCase()}`;
}

export interface Quote {
  price: number;
  currency: string;
}

/** FX is quoted against one base; derive a cross rate without relabelling an amount. */
export function convertInvestmentValue(amount: number, source: string, target: string, fx: FxRates | null): number | null {
  if (!Number.isFinite(amount) || !source || !target) return null;
  if (source === target) return amount;
  if (!fx) return null;
  const from = source === fx.base ? 1 : fx.rates[source];
  const to = target === fx.base ? 1 : fx.rates[target];
  if (!Number.isFinite(from) || from <= 0 || !Number.isFinite(to) || to <= 0) return null;
  const value = amount * from / to;
  return Number.isFinite(value) ? value : null;
}

/** A current FX rate is not evidence of the rate used to settle a historical purchase. */
export function settledPurchaseValue(holding: Pick<InvestmentHolding, 'value' | 'purchaseCurrency' | 'currency' | 'costBasisKnown' | 'originalCostTotal' | 'originalCostCurrency'>, currency: string): number | null {
  if (holding.costBasisKnown === false) return null;
  const source = holding.originalCostCurrency || holding.purchaseCurrency || holding.currency;
  const value = holding.originalCostTotal != null ? Number(holding.originalCostTotal) : holding.value;
  return source && source.trim().toUpperCase() === currency.trim().toUpperCase() && Number.isFinite(value) && value >= 0 ? value : null;
}

export function portfolioValuation(
  holdings: InvestmentHolding[],
  accounts: { balance: number; currency: string }[],
  quotes: Record<string, Quote>,
  currency: string,
  fx: FxRates | null,
) {
  let knownAssets = 0;
  let knownCash = 0;
  let cost = 0;
  let missingPositions = 0;
  let missingCash = 0;
  let missingCost = false;
  const allocation = new Map<InvestmentType | 'CASH', number>();
  for (const holding of holdings.filter(item => item.quantity > 0)) {
    const quote = quotes[quoteKey(quoteKindFor(holding.investmentType), holding.symbol)];
    const value = quote && Number.isFinite(quote.price) && quote.price > 0
      ? convertInvestmentValue(holding.quantity * quote.price, quote.currency, currency, fx) : null;
    const purchase = settledPurchaseValue(holding, currency);
    if (purchase === null) missingCost = true;
    else cost += purchase;
    if (value === null) missingPositions++;
    else {
      knownAssets += value;
      allocation.set(holding.investmentType, (allocation.get(holding.investmentType) ?? 0) + value);
    }
  }
  for (const account of accounts) {
    const value = convertInvestmentValue(account.balance, account.currency, currency, fx);
    if (value === null) missingCash++;
    else knownCash += value;
  }
  const knownTotal = knownAssets + knownCash;
  const complete = missingPositions === 0 && missingCash === 0;
  const allocationUnavailable = !complete || !Number.isFinite(knownTotal) ? 'incomplete'
    : accounts.some(account => account.balance < 0) ? 'negative_cash'
      : knownTotal <= 0 ? 'empty' : null;
  if (knownCash > 0) allocation.set('CASH', knownCash);
  return {
    knownAssets, knownCash, knownTotal, missingPositions, missingCash, complete, allocationUnavailable,
    unrealizedPnl: missingPositions === 0 && !missingCost ? knownAssets - cost : null,
    allocation: allocationUnavailable === null ? Array.from(allocation.entries()).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]) : [],
  };
}

/** Market value in the requested holding currency; missing rates stay unavailable. */
export function holdingMarketValue(
  holding: Pick<InvestmentHolding, 'symbol' | 'investmentType' | 'quantity' | 'currency'>,
  quotes: Record<string, Quote>,
  _base: string,
  fx: FxRates | null,
): number | null {
  const quote = quotes[quoteKey(quoteKindFor(holding.investmentType), holding.symbol)];
  if (!quote || !Number.isFinite(quote.price) || quote.price <= 0 || !Number.isFinite(holding.quantity)) return null;
  return convertInvestmentValue(holding.quantity * quote.price, quote.currency, holding.currency, fx);
}
