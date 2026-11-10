import { describe, expect, it } from 'vitest';
import { holdingMarketValue, quoteKey, quoteKindFor, convertInvestmentValue, portfolioValuation, settledPurchaseValue } from './investment-valuation';

const fx = { base: 'PLN', rates: { USD: 4, EUR: 4.5, PLN: 1 } };
const holding = { symbol: 'iwda.l', investmentType: 'ETF' as const, quantity: 10, currency: 'PLN' };

describe('holdingMarketValue', () => {
  it('uses the quote as is when currencies match', () => {
    const quotes = { [quoteKey('market', 'IWDA.L')]: { price: 60, currency: 'PLN' } };
    expect(holdingMarketValue(holding, quotes, 'PLN', fx)).toBe(600);
  });

  it('converts a foreign quote through the base currency', () => {
    const quotes = { [quoteKey('market', 'IWDA.L')]: { price: 150, currency: 'USD' } };
    expect(holdingMarketValue(holding, quotes, 'PLN', fx)).toBe(6000);
  });

  it('converts into a holding currency other than the base', () => {
    const quotes = { [quoteKey('market', 'IWDA.L')]: { price: 150, currency: 'USD' } };
    expect(holdingMarketValue({ ...holding, currency: 'EUR' }, quotes, 'PLN', fx)).toBeCloseTo(6000 / 4.5);
  });

  it('is null without a quote or without a rate', () => {
    expect(holdingMarketValue(holding, {}, 'PLN', fx)).toBeNull();
    const quotes = { [quoteKey('market', 'IWDA.L')]: { price: 150, currency: 'CHF' } };
    expect(holdingMarketValue(holding, quotes, 'PLN', fx)).toBeNull();
    const usd = { [quoteKey('market', 'IWDA.L')]: { price: 150, currency: 'USD' } };
    expect(holdingMarketValue(holding, usd, 'PLN', null)).toBeNull();
  });

  it('keeps crypto and market quotes apart', () => {
    expect(quoteKindFor('CRYPTO')).toBe('crypto');
    expect(quoteKindFor('PRECIOUS_METAL')).toBe('market');
    const quotes = { [quoteKey('market', 'SUI')]: { price: 114, currency: 'USD' } };
    expect(holdingMarketValue({ symbol: 'SUI', investmentType: 'CRYPTO', quantity: 1, currency: 'PLN' }, quotes, 'PLN', fx)).toBeNull();
  });
});


describe('portfolio valuation coverage', () => {
  const position = { ...holding, value: 200, purchaseCurrency: 'PLN' } as import('./data').InvestmentHolding;
  it('excludes missing quotes instead of presenting purchase cost as current value', () => {
    const result = portfolioValuation([position], [{ balance: 100, currency: 'PLN' }], {}, 'PLN', fx);
    expect(result.knownTotal).toBe(100);
    expect(result.missingPositions).toBe(1);
    expect(result.unrealizedPnl).toBeNull();
    expect(result.allocation).toEqual([]);
    expect(result.complete).toBe(false);
  });
  it('does not add EUR numbers to PLN when FX is missing', () => {
    const result = portfolioValuation([position], [{ balance: 100, currency: 'PLN' }, { balance: 500, currency: 'EUR' }],
      { 'market:IWDA.L': { price: 167.62, currency: 'EUR' } }, 'PLN', null);
    expect(result.knownTotal).toBe(100);
    expect(result.missingCash).toBe(1);
    expect(result.unrealizedPnl).toBeNull();
  });
  it('values a foreign-currency portfolio using the base FX table', () => {
    expect(convertInvestmentValue(100, 'USD', 'EUR', fx)).toBeCloseTo(400 / 4.5);
    const result = portfolioValuation([position], [{ balance: 10, currency: 'EUR' }],
      { 'market:IWDA.L': { price: 150, currency: 'USD' } }, 'EUR', fx);
    expect(result.knownTotal).toBeCloseTo(6000 / 4.5 + 10);
    expect(result.unrealizedPnl).toBeNull(); // Current FX cannot reconstruct the historical EUR cost.
    expect(result.complete).toBe(true);
  });
  it('rejects non-finite values and invalid exchange rates', () => {
    expect(convertInvestmentValue(100, 'USD', 'EUR', { base: 'PLN', rates: { USD: Infinity, EUR: 4 } })).toBeNull();
    expect(convertInvestmentValue(NaN, 'PLN', 'PLN', fx)).toBeNull();
    expect(convertInvestmentValue(10, '', 'PLN', fx)).toBeNull();
  });
});

 it('does not invent profit for unknown cost and uses the original total when known', () => {
   const position = { ...holding, value: 0, purchaseCurrency: 'PLN', costBasisKnown: false } as import('./data').InvestmentHolding;
   expect(settledPurchaseValue(position, 'PLN')).toBeNull();
   expect(portfolioValuation([position], [], { 'market:IWDA.L': { price: 100, currency: 'PLN' } }, 'PLN', fx).unrealizedPnl).toBeNull();
   expect(settledPurchaseValue({ ...position, costBasisKnown: true, originalCostTotal: '200.123456789', originalCostCurrency: 'EUR' }, 'EUR')).toBe(200.123456789);
   expect(settledPurchaseValue({ ...position, costBasisKnown: true, originalCostTotal: '200', originalCostCurrency: 'EUR' }, 'PLN')).toBeNull();
 });
