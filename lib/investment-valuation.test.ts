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
  it('matches the Android PLN and EUR fixture including cash and account scope', () => {
    // Same fixture as Android InvestmentValuationTest / PortfolioPresentationTest:
    // assets 2*20 PLN + 2*20 EUR*4, cash 100 PLN + 50 EUR*4.
    const positions = [
      { ...position, symbol: 'PKO.WA', investmentType: 'STOCK', quantity: 2, value: 20 },
      { ...position, symbol: 'VWCE.DE', investmentType: 'ETF', quantity: 2, value: 20, purchaseCurrency: 'EUR' },
    ] as import('./data').InvestmentHolding[];
    const accounts = [{ balance: 100, currency: 'PLN' }, { balance: 50, currency: 'EUR' }];
    const quotes = { 'market:PKO.WA': { price: 20, currency: 'PLN' }, 'market:VWCE.DE': { price: 20, currency: 'EUR' } };
    const rates = { base: 'PLN', rates: { EUR: 4 } };
    const all = portfolioValuation(positions, accounts, quotes, 'PLN', rates);
    expect(all.knownTotal).toBe(500);
    expect(all.knownAssets).toBe(200);
    expect(all.knownCash).toBe(300);
    expect(all.unrealizedPnl).toBeNull();
    expect(all.allocation).toEqual([['CASH', 300], ['ETF', 160], ['STOCK', 40]]);
    const single = portfolioValuation(positions.slice(0, 1), accounts.slice(0, 1), quotes, 'PLN', null);
    expect(single.knownTotal).toBe(140);
    expect(single.unrealizedPnl).toBe(20);
    expect(single.allocation).toEqual([['CASH', 100], ['STOCK', 40]]);
    const incomplete = portfolioValuation(positions, accounts, { 'market:VWCE.DE': quotes['market:VWCE.DE'] }, 'PLN', null);
    expect(incomplete.knownTotal).toBe(100);
    expect(incomplete.missingPositions).toBe(2);
    expect(incomplete.missingCash).toBe(1);
    expect(incomplete.allocation).toEqual([]);
    expect(incomplete.allocationUnavailable).toBe('incomplete');
  });
  it('does not show shares when cash cannot be valued or has a negative balance', () => {
    const quotes = { 'market:IWDA.L': { price: 20, currency: 'PLN' } };
    const missing = portfolioValuation([position], [{ balance: 100, currency: 'CHF' }], quotes, 'PLN', null);
    expect(missing.missingPositions).toBe(0);
    expect(missing.allocationUnavailable).toBe('incomplete');
    expect(missing.allocation).toEqual([]);
    const negative = portfolioValuation([position], [{ balance: -50, currency: 'PLN' }], quotes, 'PLN', null);
    expect(negative.knownTotal).toBe(150);
    expect(negative.allocationUnavailable).toBe('negative_cash');
    expect(negative.allocation).toEqual([]);
    expect(portfolioValuation([], [], {}, 'PLN', null).allocationUnavailable).toBe('empty');
  });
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
