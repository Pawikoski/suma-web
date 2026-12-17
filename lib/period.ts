import { Category, Transaction } from './data';

export function availableMonths(transactions: Transaction[], fallbackMonth: string): string[] {
  return Array.from(new Set([fallbackMonth, ...transactions.map(tx => tx.date.slice(0, 7))]))
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a));
}

export function filterTransactionsByMonth(transactions: Transaction[], month: string): Transaction[] {
  if (month === 'all') return transactions;
  return transactions.filter(tx => tx.date.startsWith(month));
}

/** `toBase` converts a split into the main currency (null = no rate, the split is left out); by default amounts are used as they are. */
export function categoriesForMonth(
  categories: Category[],
  transactions: Transaction[],
  month: string,
  toBase: (amount: number, currency: string) => number | null = amount => amount,
): Category[] {
  const { spentByCategory, countByCategory } = summarizePeriod(
    categories, filterTransactionsByMonth(transactions, month), toBase,
  );
  return categories.map(category => ({
    ...category,
    spent: spentByCategory.get(category.id) ?? 0,
    txCount: countByCategory.get(category.id)?.size ?? 0,
  }));
}

/** Cancel matching amounts per category only after filtering by period and accounts. */
export function summarizePeriod(
  categories: Category[],
  transactions: Transaction[],
  toBase: (amount: number, currency: string) => number | null,
  selectedIds?: Set<string>,
) {
  const netIds = new Set(categories.filter(c => c.netInSummary).map(c => c.id));
  const spentByCategory = new Map<string, number>();
  const received = new Map<string, number>();
  const countByCategory = new Map<string, Set<string>>();
  const skipped = new Set<string>();
  let income = 0;
  let expense = 0;
  for (const tx of transactions) {
    if (tx.type === 'transfer') continue;
    // Keep the existing gross display of ordinary transactions. Only confirmed
    // summary amounts may participate in netting, including on mixed receipts.
    const hasNetSplit = tx.splits.some(split => split.categoryId && netIds.has(split.categoryId));
    if (hasNetSplit && tx.reviewStatus && tx.reviewStatus !== 'APPROVED') continue;
    const value = hasNetSplit
      ? tx.summaryAmount ?? (tx.countInSummary ? Math.abs(tx.amount) : 0)
      : Math.abs(tx.amount);
    if (value <= 0) continue;
    const amount = toBase(value, tx.currency);
    if (amount === null) {
      skipped.add(tx.currency);
      continue;
    }
    const weight = tx.splits.reduce((sum, split) => sum + split.amount, 0);
    let selectedAmount = selectedIds ? 0 : amount;
    for (const split of tx.splits) {
      const id = split.categoryId;
      if (!id || (selectedIds && !selectedIds.has(id))) continue;
      const share = weight > 0 && (hasNetSplit || selectedIds)
        ? amount * (split.amount / weight) : toBase(split.amount, tx.currency);
      if (share == null) continue;
      if (selectedIds) selectedAmount += share;
      if (tx.type === 'income' && !netIds.has(id)) continue;
      const bucket = tx.type === 'income' ? received : spentByCategory;
      bucket.set(id, (bucket.get(id) ?? 0) + share);
      const ids = countByCategory.get(id) ?? new Set<string>();
      ids.add(tx.id);
      countByCategory.set(id, ids);
    }
    if (tx.type === 'income') income += selectedAmount;
    else expense += selectedAmount;
  }
  for (const id of netIds) {
    const spent = spentByCategory.get(id) ?? 0;
    const offset = Math.min(spent, received.get(id) ?? 0);
    spentByCategory.set(id, spent - offset);
    income -= offset;
    expense -= offset;
  }
  return { income, expense, spentByCategory, countByCategory, skipped: [...skipped] };
}
