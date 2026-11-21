import { ParsedSyncResponse } from './schemas/sync';

export type SyncAccount = ParsedSyncResponse['server_changes']['accounts'][number];

export interface SyncAppliedItem {
  id: string;
  status: string;
  server_version?: number;
  server_updated_at?: string | null;
  reason?: string;
}

export interface SyncErrorItem {
  model: string;
  id?: string;
  error: string;
  detail?: string;
}

export interface SyncConflictItem {
  model: string;
  id: string;
  resolution: string;
  server_record?: unknown;
  client_record?: unknown;
}

export type SyncCategory = ParsedSyncResponse['server_changes']['categories'][number];

export type SyncTransaction = ParsedSyncResponse['server_changes']['transactions'][number];

export type SyncVehicle = ParsedSyncResponse['server_changes']['vehicles'][number];
type SyncRefuelLine = NonNullable<ParsedSyncResponse['server_changes']['transaction_splits'][number]['refuel']>;

export interface SyncTransactionSplit {
  refuel?: SyncRefuelLine | null;
  id: string;
  transaction_id: string | null;
  category_id: string | null;
  amount: string;
  name: string;
  quantity: number;
  unit: string;
  unit_price: string | null;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncTransactionPhoto {
  id: string;
  transaction_id: string | null;
  mime_type: string;
  content_hash: string;
  image_base64: string | null;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncRecurringCategorySplit {
  category_id: string;
  amount: string;
}

export interface SyncRecurringTransaction {
  id: string;
  from_account_id: string | null;
  to_account_id: string | null;
  type: 'EXPENSE' | 'INCOME' | 'TRANSFER';
  total_amount: string | null;
  account_currency: string | null;
  transaction_amount: string | null;
  transaction_currency: string | null;
  exchange_rate: number | null;
  to_account_amount: string | null;
  to_account_currency: string | null;
  notes: string | null;
  location_lat: number | null;
  location_lng: number | null;
  location_name: string | null;
  location_address: string | null;
  count_in_summary: boolean;
  summary_amount: string | null;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval_value: number;
  start_date: string;
  end_date: string | null;
  last_generated_date: string | null;
  skipped_occurrence_dates: string[];
  category_splits: SyncRecurringCategorySplit[];
  recurring_category: 'FIXED_ACCOUNT_FEE' | 'SUBSCRIPTION' | 'BILL' | 'INSURANCE' | 'LOAN' | 'SAVINGS' | 'RENTAL' | 'OTHER';
  recurring_category_label: string | null;
  is_active: boolean;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncInvestmentHolding {
  cost_basis_known?: boolean;
  original_cost_total?: string | null;
  original_cost_currency?: string | null;
  import_operation_id?: string | null;
  source_fingerprint?: string | null;
  snapshot_as_of?: string | null;

  listing_id?: string | null;
  instrument_id?: string | null;
  isin?: string | null;
  mic?: string | null;
  quote_currency?: string | null;
  crypto_id?: string | null;
  id: string;
  account_id: string | null;
  symbol: string;
  name: string;
  investment_type: 'STOCK' | 'ETF' | 'CRYPTO' | 'PRECIOUS_METAL';
  quantity: number;
  unit_price: string;
  currency: string | null;
  purchase_currency: string;
  notes: string;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncInvestmentTransaction {
  cash_amount?: string | null;
  cash_currency?: string | null;
  cost_basis_known?: boolean;
  original_cost_total?: string | null;
  original_cost_currency?: string | null;
  import_operation_id?: string | null;
  source_fingerprint?: string | null;

  id: string;
  holding_id: string | null;
  type: 'BUY' | 'SELL' | 'OPENING_BALANCE';
  quantity: number;
  unit_price: string;
  currency: string | null;
  date: string;
  notes: string;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncAccountInterest {
  id: string;
  account_id: string | null;
  annual_rate_percent: number;
  base_amount: string | null;
  start_date: string;
  end_date: string;
  tax_rate_percent: number;
  after_maturity_action: 'DISABLE' | 'TRANSFER';
  target_account_id: string | null;
  is_active: boolean;
  interest_category_id: string | null;
  monthly_payment: string | null;
  original_loan_amount: string | null;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncCategoryBudget {
  id: string;
  category_id: string | null;
  type: 'EXPENSE_BUDGET' | 'INCOME_BUDGET';
  budget_amount: string;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncAccountBudget {
  id: string;
  account_id: string | null;
  budget_amount: string;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncOverallBudget {
  id: string;
  budget_amount: string;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncAccountBudgetOverride {
  id: string;
  account_id: string | null;
  year_month: string;
  budget_amount: string;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncOverallBudgetOverride {
  id: string;
  year_month: string;
  budget_amount: string;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncSettlement {
  id: string;
  direction: 'LENT' | 'BORROWED';
  account_id: string | null;
  transaction_id: string | null;
  counterparty_name: string;
  counterparty_email: string | null;
  total_amount: string;
  currency: string | null;
  note: string | null;
  due_date: string | null;
  reminder_days_before: string;
  status: 'ACTIVE' | 'SETTLED';
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncSettlementPayment {
  id: string;
  settlement_id: string | null;
  account_id: string | null;
  transaction_id: string | null;
  amount: string;
  paid_at: string;
  note: string | null;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export interface SyncServerChanges {
  vehicles?: SyncVehicle[];
  accounts: SyncAccount[];
  account_budgets?: SyncAccountBudget[];
  categories: SyncCategory[];
  recurring_transactions?: SyncRecurringTransaction[];
  transactions: SyncTransaction[];
  transaction_splits: SyncTransactionSplit[];
  transaction_photos?: SyncTransactionPhoto[];
  category_budgets: SyncCategoryBudget[];
  overall_budgets: SyncOverallBudget[];
  account_budget_overrides?: SyncAccountBudgetOverride[];
  overall_budget_overrides?: SyncOverallBudgetOverride[];
  investment_holdings?: SyncInvestmentHolding[];
  investment_transactions?: SyncInvestmentTransaction[];
  account_interest?: SyncAccountInterest[];
  settlements?: SyncSettlement[];
  settlement_payments?: SyncSettlementPayment[];
}

export type SyncResponse = ParsedSyncResponse;
