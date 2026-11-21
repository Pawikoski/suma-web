import { parseSyncResponse } from '@/lib/schemas/sync';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  fetchSync: vi.fn(),
  postSyncChanges: vi.fn(),
}));

import { fetchSync, postSyncChanges } from '@/lib/api';
import { createInvestmentHoldingAction, tradeInvestmentHoldingAction, updateInvestmentHoldingAction } from './sync';

const mockedFetchSync = vi.mocked(fetchSync);
const mockedPostSyncChanges = vi.mocked(postSyncChanges);

const baseChange = {
  updated_at: '2026-05-10T10:00:00Z',
  deleted_at: null,
  version: 1,
};

function investmentAccount(balance = '500.00') {
  return {
    ...baseChange,
    id: 'acc-invest',
    name: 'Broker',
    type: 'INVESTMENT',
    category: 'BASIC',
    balance,
    currency: 'PLN',
    sort_order: 1,
    is_default: false,
    is_active: true,
    include_in_net_worth: true,
    icon_name: 'ShowChart',
    icon_bg: '#EDE9FE',
    icon_color: '#8B5CF6',
    notes: null,
    liability_kind: null,
    credit_limit: null,
    statement_day: null,
    payment_due_day: null,
    liability_principal: null,
    liability_monthly_payment: null,
    payment_account_id: null,
    credit_card_last4: null,
    credit_card_theme: null,
  } as const;
}

function holding() {
  return {
    ...baseChange,
    id: 'holding-aapl',
    account_id: 'acc-invest',
    symbol: 'AAPL',
    name: 'Apple',
    investment_type: 'STOCK',
    quantity: 2,
    unit_price: '100.00',
    currency: 'PLN',
    purchase_currency: 'PLN',
    notes: '',
  } as const;
}

describe('investment server actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedPostSyncChanges.mockResolvedValue(parseSyncResponse({
      request_id: 'req-1',
      new_sync_token: '2',
      applied: {},
      conflicts: [],
      errors: [],
      server_changes: { accounts: [], categories: [], transactions: [], transaction_splits: [], category_budgets: [], overall_budgets: [] },
    }));
  });

  function withHolding(extra = {}, accountExtra = {}) {
    mockedFetchSync.mockResolvedValue(parseSyncResponse({
      request_id: 'identity', new_sync_token: '1', applied: {}, conflicts: [], errors: [],
      server_changes: { accounts: [{ ...investmentAccount(), ...accountExtra }], investment_holdings: [{ ...holding(), ...extra }],
        investment_transactions: [], categories: [], transactions: [], transaction_splits: [], category_budgets: [], overall_budgets: [] },
    }));
  }
  const identity = { listing_id: 'bc91f0b6-47c4-47d3-baa8-31a9039c7036', instrument_id: 'ba1fac41-89c3-47a2-a09f-c796566d050a', mic: 'XNAS', quote_currency: 'USD' };

  it('preserves the listing through edit and keeps quote currency separate from cost', async () => {
    withHolding(identity);
    const result = await updateInvestmentHoldingAction({ id: 'holding-aapl', accountId: 'acc-invest', symbol: 'AAPL', name: 'Apple', investmentType: 'STOCK', quantity: 2, unitPrice: 100, currency: 'PLN', notes: 'Changed' });
    expect(result.ok).toBe(true);
    expect(mockedPostSyncChanges).toHaveBeenCalledWith(expect.objectContaining({ investment_holdings: [expect.objectContaining({ ...identity, purchase_currency: 'PLN' })] }), 0);
  });

  it('clears old listing metadata after a manual symbol change', async () => {
    withHolding(identity);
    const result = await updateInvestmentHoldingAction({ id: 'holding-aapl', accountId: 'acc-invest', symbol: 'MSFT', name: 'Microsoft', investmentType: 'STOCK', quantity: 2, unitPrice: 100, currency: 'PLN' });
    expect(result.ok).toBe(true);
    expect(mockedPostSyncChanges).toHaveBeenCalledWith(expect.objectContaining({ investment_holdings: [expect.objectContaining({ listing_id: null, instrument_id: null, mic: null, quote_currency: null })] }), 0);
  });

  it('does not merge a cryptocurrency into an equity with the same symbol', async () => {
    withHolding({ symbol: 'SUI' });
    const result = await createInvestmentHoldingAction({ accountId: 'acc-invest', symbol: 'SUI', name: 'Sui', investmentType: 'CRYPTO', quantity: 3, unitPrice: 10, currency: 'PLN' });
    expect(result.ok).toBe(true);
    expect(mockedPostSyncChanges).toHaveBeenCalledWith(expect.objectContaining({ investment_holdings: [expect.objectContaining({ investment_type: 'CRYPTO', quantity: 3 })] }), 0);
  });

  it('opens a holding without spending free cash', async () => {
    mockedFetchSync.mockResolvedValue(parseSyncResponse({
      request_id: 'req-1',
      new_sync_token: '1',
      applied: {},
      conflicts: [],
      errors: [],
      server_changes: {
        accounts: [investmentAccount()],
        investment_holdings: [],
        investment_transactions: [],
        categories: [],
        transactions: [],
        transaction_splits: [],
        category_budgets: [],
        overall_budgets: [],
      },
    }));

    const result = await createInvestmentHoldingAction({
      accountId: 'acc-invest',
      symbol: 'aapl',
      name: 'Apple',
      investmentType: 'STOCK',
      quantity: 2,
      unitPrice: 100,
      currency: 'PLN',
      notes: '',
    });

    expect(result.ok).toBe(true);
    expect(mockedPostSyncChanges).toHaveBeenCalledWith(expect.not.objectContaining({ accounts: expect.anything() }), 0);
    expect(mockedPostSyncChanges).toHaveBeenCalledWith(expect.objectContaining({
      investment_holdings: [expect.objectContaining({ symbol: 'AAPL', quantity: 2, unit_price: '100.00000000', notes: '' })],
      investment_transactions: [expect.objectContaining({ type: 'OPENING_BALANCE', quantity: 2, unit_price: '100.00000000', notes: '' })],
    }), 0);
  });

  it('preserves unknown cost and provenance after a sale, settling cash in the account currency', async () => {
    const provenance = { import_operation_id: 'bc91f0b6-47c4-47d3-baa8-31a9039c7036', source_fingerprint: 'a'.repeat(64), snapshot_as_of: '2026-11-09' };
    withHolding({ ...provenance, cost_basis_known: false, unit_price: '0', currency: 'EUR', purchase_currency: 'EUR' });
    expect((await tradeInvestmentHoldingAction({ holdingId: 'holding-aapl', type: 'SELL', quantity: 1, unitPrice: 150 })).ok).toBe(true);
    expect(mockedPostSyncChanges).toHaveBeenCalledWith(expect.objectContaining({
      accounts: [expect.objectContaining({ balance: '650.00' })],
      investment_holdings: [expect.objectContaining({ ...provenance, quantity: 1, cost_basis_known: false, original_cost_total: null, unit_price: '0.00000000' })],
      investment_transactions: [expect.objectContaining({ type: 'SELL', currency: 'PLN', unit_price: '150.00000000' })],
    }), 0);
  });

  it('books investment cash separately from the regular account ledger', async () => {
    withHolding({}, { balance_anchor: '350.00' });

    const result = await tradeInvestmentHoldingAction({ holdingId: 'holding-aapl', type: 'SELL', quantity: 0.5, unitPrice: 110 });

    expect(result.ok).toBe(true);
    expect(mockedPostSyncChanges).toHaveBeenCalledWith(expect.objectContaining({
      accounts: [expect.objectContaining({ balance: '555.00', balance_anchor: '405.00' })],
      investment_transactions: [expect.objectContaining({ type: 'SELL', cash_amount: '55.00', cash_currency: 'PLN' })],
    }), 0);
  });

  it('rejects merging costs from different currencies before sending any changes', async () => {
    withHolding({ purchase_currency: 'EUR' });
    const result = await tradeInvestmentHoldingAction({ holdingId: 'holding-aapl', type: 'BUY', quantity: 1, unitPrice: 150 });
    expect(result.ok).toBe(false);
    expect(mockedPostSyncChanges).not.toHaveBeenCalled();
  });

  it('keeps exact original cost on a note-only edit and allows an unknown-cost position', async () => {
    withHolding({ original_cost_total: '200.000000000000000001', original_cost_currency: 'PLN' });
    await updateInvestmentHoldingAction({ id: 'holding-aapl', accountId: 'acc-invest', symbol: 'AAPL', name: 'Apple', investmentType: 'STOCK', quantity: 2, unitPrice: 100, currency: 'PLN', notes: 'Note' });
    expect(mockedPostSyncChanges).toHaveBeenLastCalledWith(expect.objectContaining({ investment_holdings: [expect.objectContaining({ original_cost_total: '200.000000000000000001' })] }), 0);
    await updateInvestmentHoldingAction({ id: 'holding-aapl', accountId: 'acc-invest', symbol: 'AAPL', name: 'Apple', investmentType: 'STOCK', quantity: 2, unitPrice: 0, costBasisKnown: false, currency: 'PLN' });
    expect(mockedPostSyncChanges).toHaveBeenLastCalledWith(expect.objectContaining({ investment_holdings: [expect.objectContaining({ cost_basis_known: false, original_cost_total: null })] }), 0);
  });

  it('rejects buy trades when free cash is too low', async () => {
    mockedFetchSync.mockResolvedValue(parseSyncResponse({
      request_id: 'req-1',
      new_sync_token: '1',
      applied: {},
      conflicts: [],
      errors: [],
      server_changes: {
        accounts: [investmentAccount('50.00')],
        investment_holdings: [holding()],
        investment_transactions: [],
        categories: [],
        transactions: [],
        transaction_splits: [],
        category_budgets: [],
        overall_budgets: [],
      },
    }));

    const result = await tradeInvestmentHoldingAction({
      holdingId: 'holding-aapl',
      type: 'BUY',
      quantity: 1,
      unitPrice: 100,
      notes: '',
    });

    expect(result).toEqual({ ok: false, message: 'Brak wystarczających wolnych środków na tym koncie.' });
    expect(mockedPostSyncChanges).not.toHaveBeenCalled();
  });

  it('never sends null notes with a trade (API rejects null)', async () => {
    mockedFetchSync.mockResolvedValue(parseSyncResponse({
      request_id: 'req-1',
      new_sync_token: '1',
      applied: {},
      conflicts: [],
      errors: [],
      server_changes: {
        accounts: [investmentAccount('500.00')],
        investment_holdings: [holding()],
        investment_transactions: [],
        categories: [],
        transactions: [],
        transaction_splits: [],
        category_budgets: [],
        overall_budgets: [],
      },
    }));

    const result = await tradeInvestmentHoldingAction({
      holdingId: 'holding-aapl',
      type: 'BUY',
      quantity: 1,
      unitPrice: 100,
      notes: '',
    });

    expect(result.ok).toBe(true);
    const payload = mockedPostSyncChanges.mock.calls[0][0] as Record<string, Array<{ notes?: unknown }>>;
    expect(payload.investment_holdings[0].notes).toBe('');
    expect(payload.investment_transactions[0].notes).toBe('');
  });

  it('rejects trades for non-investment accounts', async () => {
    mockedFetchSync.mockResolvedValue(parseSyncResponse({
      request_id: 'req-1',
      new_sync_token: '1',
      applied: {},
      conflicts: [],
      errors: [],
      server_changes: {
        accounts: [{ ...investmentAccount(), type: 'BANK' }],
        investment_holdings: [holding()],
        investment_transactions: [],
        categories: [],
        transactions: [],
        transaction_splits: [],
        category_budgets: [],
        overall_budgets: [],
      },
    }));

    const result = await tradeInvestmentHoldingAction({
      holdingId: 'holding-aapl',
      type: 'SELL',
      quantity: 1,
      unitPrice: 100,
      notes: '',
    });

    expect(result).toEqual({ ok: false, message: 'Nie znaleziono aktywnego konta inwestycyjnego.' });
    expect(mockedPostSyncChanges).not.toHaveBeenCalled();
  });
});
