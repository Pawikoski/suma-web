import { z } from 'zod';

const nullableString = z.string().nullable();
const optionalNullableString = z.string().nullable().optional();
const decimalLike = z.union([z.string(), z.number()]).transform(String);
const nonnegativeDecimalLike = decimalLike.refine(value => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && value.trim() !== '' && parsed >= 0;
}, 'Wartość musi być nieujemną liczbą.');
const syncBaseFields = {
  id: z.string(),
  updated_at: z.string(),
  deleted_at: optionalNullableString.default(null),
  version: z.number(),
};

export const syncAccountSchema = z.object({
  ...syncBaseFields,
  name: z.string(),
  type: z.string(),
  category: z.string(),
  balance: decimalLike,
  balance_anchor: decimalLike.nullable().optional(),
  parent_id: optionalNullableString,
  currency: z.string(),
  sort_order: z.number(),
  is_default: z.boolean(),
  is_active: z.boolean(),
  include_in_net_worth: z.boolean(),
  icon_name: z.string().nullable().optional().default(''),
  icon_bg: z.string().nullable().optional().default('#FFFFFF'),
  icon_color: z.string().nullable().optional().default('#000000'),
  notes: nullableString,
  liability_kind: optionalNullableString.default(null),
  credit_limit: decimalLike.nullable().optional().default(null),
  statement_day: z.number().nullable().optional().default(null),
  payment_due_day: z.number().nullable().optional().default(null),
  liability_principal: decimalLike.nullable().optional().default(null),
  liability_monthly_payment: decimalLike.nullable().optional().default(null),
  payment_account_id: optionalNullableString.default(null),
  credit_card_last4: optionalNullableString.default(null),
  credit_card_theme: optionalNullableString.default(null),
});

export const syncCategorySchema = z.object({
  is_fuel: z.boolean().optional(),
  net_in_summary: z.boolean().optional(),
  ...syncBaseFields,
  name: z.string(),
  types: z.array(z.string()),
  icon_name: z.string(),
  icon_bg: z.string(),
  icon_color: z.string(),
  sort_order: z.number(),
  is_default: z.boolean(),
  is_system: z.boolean(),
  // Free-plan lock (API 0.13.0+); older servers omit it.
  is_locked: z.boolean().optional().default(false),
  // Key of an untouched default category (API 0.14.0+); empty for custom or renamed ones.
  default_key: z.string().optional().default(''),
  parent_category_id: optionalNullableString.default(null),
  essentiality: z.string().optional(),
  classification_source: z.string().optional(),
});

export const syncTransactionSchema = z.object({
  refuel_vehicle_id: optionalNullableString,
  refuel_odometer_km: z.number().int().nullable().optional(),
  ...syncBaseFields,
  type: z.enum(['EXPENSE', 'INCOME', 'TRANSFER']),
  total_amount: decimalLike,
  from_account_id: z.string(),
  to_account_id: nullableString,
  account_link_state: z.enum(['COMPLETE', 'MISSING_DESTINATION']).optional().default('COMPLETE'),
  missing_destination_reason: z.enum(['LEGACY', 'ABSENT_IN_FILE', 'REFERENCE_NOT_FOUND']).nullable().optional().default(null),
  account_currency: z.string(),
  transaction_amount: decimalLike.nullable().optional().default(null),
  transaction_currency: optionalNullableString.default(null),
  exchange_rate: z.number().nullable().optional().default(null),
  to_account_amount: decimalLike.nullable().optional().default(null),
  to_account_currency: optionalNullableString.default(null),
  recurring_transaction_id: optionalNullableString.default(null),
  recurring_occurrence_date: optionalNullableString,
  recurring_match_decision: z.string().optional(),
  purpose: z.string().optional(),
  asset_account_id: optionalNullableString,
  asset_gross_amount: decimalLike.nullable().optional(),
  asset_fee_amount: decimalLike.nullable().optional(),
  asset_cost_basis: decimalLike.nullable().optional(),
  asset_realized_pnl: decimalLike.nullable().optional(),
  merchant_id: optionalNullableString,
  merchant_name: optionalNullableString,
  merchant_key: optionalNullableString,
  merchant_classification_source: z.string().optional(),
  is_refund: z.boolean().optional(),
  refund_of_transaction_id: optionalNullableString,
  date_time: z.string(),
  notes: nullableString,
  location_lat: z.number().nullable().optional().default(null),
  location_lng: z.number().nullable().optional().default(null),
  location_name: nullableString,
  location_address: nullableString,
  is_from_receipt: z.boolean().optional().default(false),
  is_from_notification_parser: z.boolean().optional().default(false),
  review_status: optionalNullableString.default(null),
  parser_notification_key: optionalNullableString.default(null),
  count_in_summary: z.boolean(),
  summary_amount: decimalLike.nullable().optional().default(null),
});

export const syncTransactionSplitSchema = z.object({
  refuel: z.object({
    grade: z.enum(['LPG', 'Pb95', 'Pb98', 'ON', 'ON premium']),
    basis: z.enum(['litres', 'unit_price']),
    value: decimalLike,
    full: z.boolean(),
    gap: z.boolean(),
  }).nullable().optional(),
  ...syncBaseFields,
  transaction_id: z.string().nullable(),
  category_id: z.string().nullable(),
  amount: decimalLike,
  name: z.string().optional().default(''),
  quantity: z.number().optional().default(1),
  unit: z.string().optional().default('pcs'),
  unit_price: decimalLike.nullable().optional().default(null),
});

export const syncTransactionPhotoSchema = z.object({
  ...syncBaseFields,
  transaction_id: optionalNullableString.default(null),
  mime_type: z.string().optional().default('image/jpeg'),
  content_hash: z.string().optional().default(''),
  image_base64: optionalNullableString.default(null),
});

export const syncRecurringCategorySplitSchema = z.object({
  category_id: z.string(),
  amount: decimalLike,
});

export const syncRecurringTransactionSchema = z.object({
  ...syncBaseFields,
  from_account_id: optionalNullableString.default(null),
  to_account_id: optionalNullableString.default(null),
  type: z.enum(['EXPENSE', 'INCOME', 'TRANSFER']),
  total_amount: decimalLike.nullable().optional().default(null),
  account_currency: optionalNullableString.default(null),
  transaction_amount: decimalLike.nullable().optional().default(null),
  transaction_currency: optionalNullableString.default(null),
  exchange_rate: z.number().nullable().optional().default(null),
  to_account_amount: decimalLike.nullable().optional().default(null),
  to_account_currency: optionalNullableString.default(null),
  notes: optionalNullableString.default(null),
  location_lat: z.number().nullable().optional().default(null),
  location_lng: z.number().nullable().optional().default(null),
  location_name: optionalNullableString.default(null),
  location_address: optionalNullableString.default(null),
  count_in_summary: z.boolean().optional().default(true),
  summary_amount: decimalLike.nullable().optional().default(null),
  frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']),
  interval_value: z.number().int().positive().optional().default(1),
  start_date: z.string(),
  end_date: optionalNullableString.default(null),
  last_generated_date: optionalNullableString.default(null),
  skipped_occurrence_dates: z.array(z.string()).optional().default([]),
  category_splits: z.array(syncRecurringCategorySplitSchema).optional().default([]),
  recurring_category: z.enum(['FIXED_ACCOUNT_FEE', 'SUBSCRIPTION', 'BILL', 'INSURANCE', 'LOAN', 'SAVINGS', 'RENTAL', 'OTHER']).optional().default('OTHER'),
  recurring_category_label: optionalNullableString.default(null),
  is_active: z.boolean().optional().default(true),
});

export const syncCategoryBudgetSchema = z.object({
  ...syncBaseFields,
  category_id: z.string().nullable(),
  type: z.enum(['EXPENSE_BUDGET', 'INCOME_BUDGET']),
  budget_amount: decimalLike,
});

export const syncAccountBudgetSchema = z.object({
  ...syncBaseFields,
  account_id: optionalNullableString.default(null),
  budget_amount: decimalLike,
});

export const syncOverallBudgetSchema = z.object({
  ...syncBaseFields,
  budget_amount: decimalLike,
});

export const syncAccountBudgetOverrideSchema = z.object({
  ...syncBaseFields,
  account_id: optionalNullableString.default(null),
  year_month: z.string(),
  budget_amount: decimalLike,
});

export const syncOverallBudgetOverrideSchema = z.object({
  ...syncBaseFields,
  year_month: z.string(),
  budget_amount: decimalLike,
});

const investmentCostFields = {
  cost_basis_known: z.boolean().optional().default(true),
  original_cost_total: nonnegativeDecimalLike.nullable().optional(),
  original_cost_currency: z.string().min(1).max(12).nullable().optional(),
  import_operation_id: z.string().uuid().nullable().optional(),
  source_fingerprint: z.string().max(64).nullable().optional(),
};
function validInvestmentCost(value: { cost_basis_known: boolean; original_cost_total?: string | null; original_cost_currency?: string | null; unit_price: string }) {
  if (!value.cost_basis_known) return value.original_cost_total == null && Number(value.unit_price) === 0;
  return value.original_cost_total != null ? Boolean(value.original_cost_currency) : Number(value.unit_price) > 0;
}

export const syncInvestmentHoldingSchema = z.object({
  ...investmentCostFields,
  snapshot_as_of: z.iso.date().nullable().optional(),
  listing_id: z.string().uuid().nullable().optional(),
  instrument_id: z.string().uuid().nullable().optional(),
  isin: z.string().max(12).nullable().optional(),
  mic: z.string().max(4).nullable().optional(),
  quote_currency: z.string().max(12).nullable().optional(),
  crypto_id: z.string().max(255).nullable().optional(),
  ...syncBaseFields,
  account_id: optionalNullableString.default(null),
  symbol: z.string(),
  name: z.string(),
  investment_type: z.enum(['STOCK', 'ETF', 'CRYPTO', 'PRECIOUS_METAL']),
  quantity: z.number().nonnegative(),
  unit_price: nonnegativeDecimalLike,
  currency: z.string(),
  purchase_currency: z.string(),
  notes: z.string().optional().default(''),
}).refine(validInvestmentCost, 'Niespójny koszt pozycji.');

export const syncInvestmentTransactionSchema = z.object({
  cash_amount: nonnegativeDecimalLike.nullable().optional(),
  cash_currency: z.string().regex(/^[A-Z0-9]{1,12}$/).nullable().optional(),
  ...investmentCostFields,
  ...syncBaseFields,
  holding_id: optionalNullableString.default(null),
  type: z.enum(['BUY', 'SELL', 'OPENING_BALANCE']),
  quantity: z.number().nonnegative(),
  unit_price: nonnegativeDecimalLike,
  currency: z.string(),
  date: z.string(),
  notes: z.string().optional().default(''),
}).refine(value => validInvestmentCost(value) && (value.type === 'OPENING_BALANCE'
  ? Boolean(value.import_operation_id && value.source_fingerprint) && (!value.cost_basis_known || value.original_cost_total != null)
  : value.cost_basis_known && value.quantity > 0 && Number(value.unit_price) > 0), 'Niespójna operacja inwestycyjna.')
  .refine(value => (value.cash_amount == null && value.cash_currency == null) ||
    (value.cash_amount != null && value.cash_currency != null && value.type !== 'OPENING_BALANCE'),
  'Kwota i waluta rozliczenia muszą występować razem; stan posiadania nie zmienia gotówki.');

export const syncAccountInterestSchema = z.object({
  ...syncBaseFields,
  account_id: optionalNullableString.default(null),
  annual_rate_percent: z.number(),
  base_amount: decimalLike.nullable().optional().default(null),
  start_date: z.string(),
  end_date: z.string(),
  tax_rate_percent: z.number().optional().default(19),
  after_maturity_action: z.enum(['DISABLE', 'TRANSFER']).optional().default('DISABLE'),
  target_account_id: optionalNullableString.default(null),
  is_active: z.boolean().optional().default(true),
  interest_category_id: optionalNullableString.default(null),
  monthly_payment: decimalLike.nullable().optional().default(null),
  original_loan_amount: decimalLike.nullable().optional().default(null),
});

export const syncSettlementSchema = z.object({
  ...syncBaseFields,
  direction: z.enum(['LENT', 'BORROWED']),
  account_id: optionalNullableString.default(null),
  transaction_id: optionalNullableString.default(null),
  counterparty_name: z.string(),
  counterparty_email: optionalNullableString.default(null),
  total_amount: decimalLike,
  currency: optionalNullableString.default(null),
  note: optionalNullableString.default(null),
  due_date: optionalNullableString.default(null),
  reminder_days_before: z.string().optional().default('1'),
  status: z.enum(['ACTIVE', 'SETTLED']).optional().default('ACTIVE'),
});

export const syncSettlementPaymentSchema = z.object({
  ...syncBaseFields,
  settlement_id: optionalNullableString.default(null),
  account_id: optionalNullableString.default(null),
  transaction_id: optionalNullableString.default(null),
  amount: decimalLike,
  paid_at: z.string(),
  note: optionalNullableString.default(null),
});

const syncAppliedItemSchema = z.object({
  id: z.string(),
  status: z.string(),
  server_version: z.number().optional(),
  server_updated_at: z.string().nullable().optional(),
  reason: z.string().optional(),
});

const syncAppliedSchema = z.record(z.string(), z.array(syncAppliedItemSchema));

const syncErrorSchema = z.object({
  model: z.string(),
  id: z.string().optional(),
  error: z.string(),
  detail: z.string().optional(),
});

const syncConflictSchema = z.object({
  model: z.string(),
  id: z.string(),
  resolution: z.string(),
  server_record: z.unknown().optional(),
  client_record: z.unknown().optional(),
});

export const syncResponseSchema = z.object({
  request_id: z.string(),
  new_sync_token: decimalLike.nullable(),
  sync_reset_generation: z.number().int().nonnegative().optional().default(0),
  reset_required: z.boolean().optional().default(false),
  sync_token_expired: z.boolean().optional().default(false),
  has_more: z.boolean().optional().default(false),
  next_restore_cursor: z.number().int().nonnegative().nullable().optional().default(null),
  restore_sync_token: decimalLike.nullable().optional().default(null),
  conflict_events: z.array(z.object({
    event_id: z.number(), model: z.string(), object_id: z.string(), resolution: z.string(),
    winning_record: z.record(z.string(), z.unknown()), losing_record: z.record(z.string(), z.unknown()),
    detected_at: z.string(),
  })).optional().default([]),
  applied: syncAppliedSchema.optional(),
  conflicts: z.array(syncConflictSchema).optional().default([]),
  errors: z.array(syncErrorSchema).optional().default([]),
  server_changes: z.object({
    vehicles: z.array(z.object({ ...syncBaseFields, name: z.string(), tanks: z.array(z.string()), archived: z.boolean() })).optional().default([]),
    accounts: z.array(syncAccountSchema),
    account_budgets: z.array(syncAccountBudgetSchema).optional().default([]),
    categories: z.array(syncCategorySchema),
    merchants: z.array(z.object({ ...syncBaseFields, name: z.string(), normalized_name: z.string(), classification_source: z.string() })).optional().default([]),
    merchant_aliases: z.array(z.object({ ...syncBaseFields, merchant_id: z.string().nullable(), alias: z.string(), normalized_alias: z.string(), classification_source: z.string() })).optional().default([]),
    recurring_transactions: z.array(syncRecurringTransactionSchema).optional().default([]),
    transactions: z.array(syncTransactionSchema),
    transaction_splits: z.array(syncTransactionSplitSchema),
    transaction_photos: z.array(syncTransactionPhotoSchema).optional().default([]),
    category_budgets: z.array(syncCategoryBudgetSchema),
    overall_budgets: z.array(syncOverallBudgetSchema),
    account_budget_overrides: z.array(syncAccountBudgetOverrideSchema).optional().default([]),
    overall_budget_overrides: z.array(syncOverallBudgetOverrideSchema).optional().default([]),
    investment_holdings: z.array(syncInvestmentHoldingSchema).optional().default([]),
    investment_transactions: z.array(syncInvestmentTransactionSchema).optional().default([]),
    account_interest: z.array(syncAccountInterestSchema).optional().default([]),
    settlements: z.array(syncSettlementSchema).optional().default([]),
    settlement_payments: z.array(syncSettlementPaymentSchema).optional().default([]),
  }),
});

export const syncPreferenceSchema = z.object({
  cloud_sync_enabled: z.boolean(),
  default_currency: z.string().trim().min(3).transform(value => value.toUpperCase()),
});

export type ParsedSyncResponse = z.infer<typeof syncResponseSchema>;
export type ParsedSyncPreference = z.infer<typeof syncPreferenceSchema>;

export function parseSyncResponse(input: unknown): ParsedSyncResponse {
  return syncResponseSchema.parse(input);
}

export function parseSyncPreference(input: unknown): ParsedSyncPreference {
  return syncPreferenceSchema.parse(input);
}
