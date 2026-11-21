'use client';

import { useEffect, useId, useMemo, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowDownCircle, ArrowUpCircle, ArrowLeftRight, ArrowRight, BriefcaseBusiness, Coins, LineChart, Pencil, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  createAccountAction,
  createInvestmentHoldingAction,
  deleteInvestmentHoldingAction,
  tradeInvestmentHoldingAction,
  updateInvestmentHoldingAction,
} from '@/app/actions/sync';
import { fetchHoldingQuotesAction, searchInstrumentsAction, discoverInstrumentsAction, type HoldingQuotes } from '@/app/actions/prices';
import type { InstrumentSuggestion } from '@/lib/api';
import { useVisibleListingQuotes } from '@/lib/useVisibleListingQuotes';
import { useLocalInstrumentSearch } from '@/lib/useLocalInstrumentSearch';
import { filterLocalInstruments, ownedInstruments, type InvestmentSearchKind } from '@/lib/investment-local-search';
import { useAppData } from '@/lib/AppDataContext';
import { convertInvestmentValue, holdingMarketValue, portfolioValuation, quoteKey, quoteKindFor, settledPurchaseValue } from '@/lib/investment-valuation';
import { T } from '@/lib/tokens';
import { Account, InvestmentHolding, InvestmentType } from '@/lib/data';
import { fallbackCurrency } from '@/lib/utils';
import { useActiveMonthData } from '@/lib/useActiveMonthData';
import Card from '@/components/ui/Card';
import PrivacyAmount from '@/components/ui/PrivacyAmount';
import { useSumaUiStore } from '@/lib/stores/ui-store';
import pickerStyles from './InvestmentPicker.module.css';
import * as Dialog from '@radix-ui/react-dialog';

const TYPE_META: Record<InvestmentType, { label: string; color: string; bg: string }> = {
  STOCK: { label: 'Akcje', color: '#3B82F6', bg: '#DBEAFE' },
  ETF: { label: 'ETF', color: '#10B981', bg: '#D1FAE5' },
  CRYPTO: { label: 'Krypto', color: '#F59E0B', bg: '#FEF3C7' },
  PRECIOUS_METAL: { label: 'Metale', color: '#D97706', bg: '#FEF3C7' },
};

function formatQuantity(value: number) {
  return value.toLocaleString('pl-PL', { maximumFractionDigits: 8 });
}

function PrivateQuantity({ value }: { value: number }) {
  const hidden = useSumaUiStore(state => state.privacyMode);
  return <>{hidden ? '••••••' : formatQuantity(value)}</>;
}

function QuoteDetails({ quote }: { quote: HoldingQuotes[string] }) {
  const timestamp = quote.as_of ?? quote.fetched_at;
  const date = timestamp ? new Date(timestamp) : null;
  const stale = quote.freshness === 'stale';
  const isClose = Boolean(quote.as_of && quote.price_kind === 'close');
  const label = stale ? 'Starsza cena' : isClose ? 'Zamknięcie' : quote.as_of ? 'Notowanie' : 'Pobrano';
  const formatted = date && Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', timeZone: 'UTC', ...(!isClose ? { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' as const } : {}) }).format(date)
    : null;
  const source = quote.source === 'marketstack' ? 'Marketstack' : quote.source === 'coingecko' ? 'CoinGecko' : quote.source === 'yahoo' ? 'Yahoo Finance' : null;
  return <span style={{ display: 'block', color: T.muted, fontSize: 12, lineHeight: 1.45 }}>
    {[formatted ? `${label} · ${formatted}` : null, source, !quote.as_of ? 'Data notowania nieznana' : null].filter(Boolean).join(' · ')}
  </span>;
}

function InstrumentResults({ suggestions, onChoose, enabled }: { suggestions: InstrumentSuggestion[]; onChoose: (item: InstrumentSuggestion) => void; enabled: boolean }) {
  const resultsRef = useRef<HTMLDivElement>(null);
  const prices = useVisibleListingQuotes(suggestions, enabled, resultsRef);
  const groups = new Map<string, InstrumentSuggestion[]>();
  for (const original of suggestions) {
    const item = { ...original, quote: prices.quotes[original.listingId ?? ''] ?? original.quote };
    // Only a server-confirmed identity groups listings; a shared name is insufficient.
    const key = item.instrumentId ?? item.listingId ?? `${item.type}:${item.symbol}:${item.exchange}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const listing = (item: InstrumentSuggestion) => (
    <div key={item.listingId ?? `${item.symbol}:${item.exchange}`} data-listing-id={item.listingId}>
    <button type="button"
      aria-label={`${item.name}, ${item.symbol}, ${item.exchange}, ${item.currency}, ${item.quote ? `cena ${Number(item.quote.price).toLocaleString('pl-PL', { maximumFractionDigits: 4 })} ${item.quote.currency}` : 'brak ceny'}`}
      onClick={() => onChoose(item)}
      style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.35fr)', width: '100%', alignItems: 'start', gap: 12,
        padding: '14px 0', color: T.dark, background: 'transparent', border: 0, textAlign: 'left', cursor: 'pointer' }}>
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}><strong>{item.symbol}</strong><small style={{ display: 'block', color: T.muted, marginTop: 4 }}>
        {[item.exchange, item.currency].filter(Boolean).join(' · ')}
      </small></span>
      <span style={{ textAlign: 'right', minWidth: 0, fontWeight: 750 }}>
        {item.quote ? <>{Number(item.quote.price).toLocaleString('pl-PL', { maximumFractionDigits: 4 })} {item.quote.currency}
          <small style={{ display: 'block', color: T.muted, fontWeight: 500, marginTop: 4 }}>
            <QuoteDetails quote={{ ...item.quote, price: Number(item.quote.price) }} />
          </small></> : <small style={{ color: T.muted }}>Brak ceny</small>}
      </span>
    </button>
    {item.listingId && prices.loading.has(item.listingId) && <small style={{ display: 'block', color: T.muted }}>Odświeżanie ceny…</small>}
    {item.listingId && prices.failed.has(item.listingId) && <div style={{ color: T.muted, fontSize: 12 }}>Nie udało się odświeżyć ceny.
      <button type="button" aria-label={`Ponów cenę ${item.symbol} · ${item.exchange}`} onClick={() => prices.retry(item.listingId!)}
        style={{ color: T.accent, border: 0, background: 'transparent', minHeight: 44, padding: '0 12px', cursor: 'pointer' }}>Ponów</button>
    </div>}
    </div>
  );
  return <div ref={resultsRef} style={{ display: 'grid', gap: 10 }}>
    {[...groups].map(([id, items]) => <section key={id} aria-label={items[0].name}
      className={pickerStyles.result}>
      <div className={pickerStyles.resultIdentity}>
        <span className={pickerStyles.mark} aria-hidden="true">{items[0].symbol.slice(0, 1)}</span>
        <div>
          <strong>{items[0].name}</strong>
          <small>{[items[0].symbol, items[0].exchange, items[0].currency].filter(Boolean).join(' · ')}</small>
          {items[0].matchReason === 'local_unconfirmed' && <small>Posiadana pozycja bez potwierdzonego notowania</small>}
          {items[0].matchReason === 'similar_name' && <small>Podobna nazwa — sprawdź, czy to właściwe aktywo</small>}
        </div>
      </div>
      <div role="group" aria-label={`Notowania ${items[0].name}`}>{listing(items[0])}</div>
      {items.length > 1 && <details>
        <summary style={{ color: T.accent, cursor: 'pointer', padding: '8px 0' }}>Inne giełdy ({items.length - 1})</summary>
        <div role="group" aria-label={`Inne notowania ${items[0].name}`}>{items.slice(1).map(listing)}</div>
      </details>}
    </section>)}
  </div>;
}

export default function InvestmentsScreen({ initialAccountId = 'all' }: { initialAccountId?: string }) {
  const privacyMode = useSumaUiStore(state => state.privacyMode);
  const [viewedAt] = useState(() => Date.now());
  const router = useRouter();
  const pathname = usePathname();
  const { investmentHoldings, accounts, activeMonth, baseCurrency } = useActiveMonthData();
  const { fxRates, userId } = useAppData();
  const [quotes, setQuotes] = useState<HoldingQuotes>({});
  const [accountId, setAccountId] = useState(initialAccountId);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createAccountOpen, setCreateAccountOpen] = useState(false);
  const [editingHolding, setEditingHolding] = useState<InvestmentHolding | null>(null);
  const [tradeHolding, setTradeHolding] = useState<{ holding: InvestmentHolding; type: 'BUY' | 'SELL' } | null>(null);
  const investmentAccounts = accounts.filter(account => account.rawType === 'INVESTMENT' && account.category !== 'LIABILITY' && !account.deletedAt);
  const investmentAccountIds = new Set(investmentAccounts.map(account => account.id));
  const filtered = accountId === 'all'
    ? investmentHoldings.filter(holding => holding.accountId && investmentAccountIds.has(holding.accountId))
    : investmentHoldings.filter(holding => holding.accountId === accountId && investmentAccountIds.has(holding.accountId));
  const selectedAccounts = accountId === 'all'
    ? investmentAccounts
    : investmentAccounts.filter(account => account.id === accountId);
  // Missing quotes stay unavailable; the summary displays only the known portion.
  const quoteRequestKey = investmentHoldings
    .filter(holding => holding.accountId && investmentAccountIds.has(holding.accountId))
    .map(holding => `${holding.investmentType}:${holding.symbol}`)
    .sort()
    .join('|');
  useEffect(() => {
    if (!quoteRequestKey) return;
    let cancelled = false;
    const holdings = quoteRequestKey.split('|').map(entry => {
      const [investmentType, ...symbol] = entry.split(':');
      return { investmentType, symbol: symbol.join(':') };
    });
    fetchHoldingQuotesAction({ holdings, currency: baseCurrency })
      .then(result => { if (!cancelled) setQuotes(result); })
      .catch(() => { if (!cancelled) setQuotes({}); });
    return () => { cancelled = true; };
  }, [quoteRequestKey, baseCurrency]);
  const marketValueOf = (holding: InvestmentHolding) => holdingMarketValue({ ...holding, currency: portfolioCurrency }, quotes, baseCurrency, fxRates);
  // Portfolios in different currencies are added up in the main currency; one currency stays as is.
  const portfolioCurrency = fallbackCurrency(
    selectedAccounts.length > 0 && selectedAccounts.every(account => account.currency === selectedAccounts[0].currency)
      ? selectedAccounts[0].currency
      : baseCurrency,
    filtered[0]?.currency,
    baseCurrency,
  );
  const valuation = portfolioValuation(filtered, selectedAccounts, quotes, portfolioCurrency, fxRates);
  const usesFx = filtered.some(holding => holding.quantity > 0 && quotes[quoteKey(quoteKindFor(holding.investmentType), holding.symbol)]?.currency !== portfolioCurrency && marketValueOf(holding) !== null)
    || selectedAccounts.some(account => account.balance !== 0 && account.currency !== portfolioCurrency && convertInvestmentValue(account.balance, account.currency, portfolioCurrency, fxRates) !== null);
  const fxDate = fxRates?.effectiveDate;
  const olderFx = Boolean(fxDate && viewedAt - new Date(`${fxDate}T00:00:00Z`).getTime() > 7 * 86400000);
  const investmentValue = valuation.knownAssets;
  const freeCash = valuation.knownCash;
  const totalValue = valuation.knownTotal;
  const unrealizedPnl = valuation.unrealizedPnl;
  const transactionCount = filtered.reduce((sum, holding) => sum + holding.transactions.length, 0);
  const accountById = new Map(investmentAccounts.map(account => [account.id, account]));
  const byType = valuation.allocation;

  if (investmentAccounts.length === 0) {
    return (
      <div className="screen investments-screen" style={{ minHeight: '100%', padding: 24, display: 'grid', placeItems: 'center' }}>
        <div style={{ maxWidth: 430, textAlign: 'center' }}>
          <div style={{ width: 72, height: 72, borderRadius: 20, margin: '0 auto 18px', background: T.accentLight, display: 'grid', placeItems: 'center' }}>
            <LineChart size={34} color={T.accent} />
          </div>
          <h1 style={{ fontSize: 24, color: T.dark, marginBottom: 8 }}>Brak kont inwestycyjnych</h1>
          <p style={{ fontSize: 14, color: T.muted, lineHeight: 1.5 }}>Zapisz w Sumie inwestycje, które masz u brokera. Dodaj rachunek, żeby wprowadzić pierwszą pozycję.</p>
          <button onClick={() => setCreateAccountOpen(true)} style={{ ...primaryButtonStyle, margin: '18px auto 0' }}>
            <BriefcaseBusiness size={16} color="white" /> Dodaj rachunek inwestycyjny
          </button>
          {createAccountOpen && <InvestmentAccountForm baseCurrency={baseCurrency} onClose={() => setCreateAccountOpen(false)}
            onSaved={id => {
              setCreateAccountOpen(false);
              setAccountId(id);
              setIsCreateOpen(true);
              router.refresh();
            }} />}
        </div>
      </div>
    );
  }

  return (
    <div className="screen investments-screen" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14 }}>
        <div>
          <div style={{ color: T.muted, fontSize: 12, fontWeight: 750 }}>Portfel inwestycyjny</div>
          <div style={{ color: T.dark, fontSize: 24, fontWeight: 850 }}>Pozycje i operacje</div>
        </div>
        {investmentAccounts.length > 0 && (
          <button onClick={() => setIsCreateOpen(true)} style={primaryButtonStyle}>
            <Plus size={16} color="white" /> Dodaj inwestycję
          </button>
        )}
      </div>

      <div className="investments-summary-grid" style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr .8fr', gap: 14 }}>
        <Card style={{ padding: 24, background: T.card }}>
          <div style={{ color: T.muted, fontSize: 12, fontWeight: 850, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 }}>{valuation.complete ? 'Wartość łączna' : 'Znana część portfela'}</div>
          <PrivacyAmount amount={totalValue} currency={portfolioCurrency} style={{ display: 'block', color: T.dark, fontSize: 34, fontWeight: 850 }} />
          <div style={{ color: T.muted, fontSize: 13, marginTop: 10 }}>{filtered.length} pozycji plus wolne środki</div>
          {usesFx && <div style={{ color: T.muted, fontSize: 12, marginTop: 6 }}>
            {fxDate ? `${olderFx ? 'Starsze kursy NBP' : 'Kursy NBP'} · ${fxDate}` : 'Data kursów walut nieznana'}
          </div>}
          {filtered.length > 0 && (
            <div style={{ color: T.muted, fontSize: 12, marginTop: 6 }}>
              {unrealizedPnl === null ? `Wynik niedostępny — brakuje ceny, kursu lub kosztu rozliczenia w ${portfolioCurrency}.` : <>Wynik niezrealizowany: <PrivacyAmount amount={unrealizedPnl} currency={portfolioCurrency} style={{ color: unrealizedPnl >= 0 ? T.income : T.expense, fontWeight: 800 }} /></>}
              {!valuation.complete && <div role="status">Poza sumą: {valuation.missingPositions} pozycji i {valuation.missingCash} sald gotówki. Uzupełnij ceny lub kursy walut.</div>}
            </div>
          )}
        </Card>
        <AmountMetricCard icon={<LineChart size={20} color={T.accent} />} label="Pozycje inwestycyjne" value={investmentValue} currency={portfolioCurrency} />
        <AmountMetricCard icon={<Coins size={20} color={T.warn} />} label="Wolne środki" value={freeCash} currency={portfolioCurrency} />
        <MetricCard icon={<BriefcaseBusiness size={20} color={T.accent} />} label="Operacje" value={transactionCount} />
      </div>

      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
        <button
          onClick={() => {
            if (pathname.startsWith('/investments/')) router.push(`/investments?month=${activeMonth}`);
            setAccountId('all');
          }}
          style={chipStyle(accountId === 'all')}
        >
          Wszystkie
        </button>
        {investmentAccounts.map(account => (
          <button
            key={account.id}
            onClick={() => {
              if (pathname.startsWith('/investments/')) router.push(`/investments/${account.id}?month=${activeMonth}`);
              setAccountId(account.id);
            }}
            style={chipStyle(accountId === account.id)}
          >
            {account.name}
          </button>
        ))}
      </div>

      <div className="investments-layout-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {filtered.length === 0 ? (
            <EmptyHoldingsCard onCreate={() => setIsCreateOpen(true)} />
          ) : (
            filtered.map(holding => (
              <HoldingCard
                key={holding.id}
                holding={holding}
                marketValue={marketValueOf(holding)}
                quote={quotes[quoteKey(quoteKindFor(holding.investmentType), holding.symbol)]}
                displayCurrency={portfolioCurrency}
                costValue={settledPurchaseValue(holding, portfolioCurrency)}
                onBuy={() => setTradeHolding({ holding, type: 'BUY' })}
                onSell={() => setTradeHolding({ holding, type: 'SELL' })}
                onEdit={() => setEditingHolding(holding)}
              />
            ))
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card style={{ padding: 18 }}>
            <div style={{ color: T.dark, fontSize: 15, fontWeight: 850, marginBottom: 14 }}>Struktura portfela</div>
            <div aria-label="Udziały portfela" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {privacyMode ? <span>Struktura ukryta</span> : <>
              {byType.length === 0 && (
                <div style={{ color: T.muted, fontSize: 13, lineHeight: 1.45 }}>{valuation.allocationUnavailable === 'incomplete'
                  ? 'Struktura będzie dostępna po uzupełnieniu cen i kursów walut aktywów oraz gotówki.'
                  : valuation.allocationUnavailable === 'negative_cash'
                    ? 'Udziały procentowe są niedostępne przy ujemnym saldzie gotówki. Saldo nadal jest uwzględnione w wartości portfela.'
                    : 'Struktura pojawi się, gdy portfel będzie miał dodatnią wartość.'}</div>
              )}
              {byType.map(([type, value]) => {
                const meta = type === 'CASH' ? { label: 'Wolne środki', color: T.muted } : TYPE_META[type];
                const pct = value / totalValue * 100;
                return (
                  <div key={type}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 5 }}>
                      <span style={{ color: T.mid, fontSize: 13, fontWeight: 750 }}>{meta.label}</span>
                      <span style={{ color: T.dark, fontSize: 13, fontWeight: 850 }}>{pct.toLocaleString('pl-PL', { maximumFractionDigits: 1 })}%</span>
                    </div>
                    <div style={{ height: 7, borderRadius: 999, background: T.bg, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${Math.min(100, pct)}%`, background: meta.color }} />
                    </div>
                  </div>
                );
              })}
              </>}
            </div>
          </Card>

          <Card style={{ padding: 18 }}>
            <div style={{ color: T.dark, fontSize: 15, fontWeight: 850, marginBottom: 14 }}>Ostatnie operacje</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {transactionCount === 0 && (
                <div style={{ color: T.muted, fontSize: 13, lineHeight: 1.45 }}>Kupno, sprzedaż i koszt otwarcia pojawią się tutaj po pierwszym zapisie operacji.</div>
              )}
              {filtered
                .flatMap(holding => holding.transactions.map(tx => ({ tx, holding })))
                .sort((a, b) => b.tx.date.localeCompare(a.tx.date))
                .slice(0, 8)
                .map(({ tx, holding }) => (
                  <div key={tx.id} style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: 10, alignItems: 'center' }}>
                    <div style={{ width: 32, height: 32, borderRadius: 10, background: tx.type === 'OPENING_BALANCE' ? T.bg : tx.type === 'BUY' ? T.incomeSoft : T.expenseSoft, display: 'grid', placeItems: 'center' }}>
                      {tx.type === 'OPENING_BALANCE' ? <BriefcaseBusiness size={17} color={T.muted} /> : tx.type === 'BUY' ? <ArrowDownCircle size={17} color={T.income} /> : <ArrowUpCircle size={17} color={T.expense} />}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: T.dark, fontSize: 13, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{holding.symbol}</div>
                      <div style={{ color: T.muted, fontSize: 11 }}>{tx.date}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ color: tx.type === 'OPENING_BALANCE' ? T.muted : tx.type === 'BUY' ? T.income : T.expense, fontSize: 12, fontWeight: 850 }}>{tx.type === 'OPENING_BALANCE' ? 'Stan portfela' : tx.type === 'BUY' ? 'Kupno' : 'Sprzedaż'}</div>
                      <div style={{ color: T.muted, fontSize: 11 }}><PrivateQuantity value={tx.quantity} /></div>
                    </div>
                  </div>
                ))}
            </div>
          </Card>
        </div>
      </div>
      {isCreateOpen && <HoldingFormModal key={userId} accounts={investmentAccounts} holdings={investmentHoldings} quotes={quotes} userId={userId} initialAccountId={accountId === 'all' ? undefined : accountId} baseCurrency={baseCurrency} onClose={() => setIsCreateOpen(false)} />}
      {editingHolding && <HoldingFormModal key={`${userId}:${editingHolding.id}`} accounts={investmentAccounts} holdings={investmentHoldings} quotes={quotes} userId={userId} baseCurrency={baseCurrency} holding={editingHolding} onClose={() => setEditingHolding(null)} />}
      {tradeHolding && <TradeModal
        holding={tradeHolding.holding}
        account={tradeHolding.holding.accountId ? accountById.get(tradeHolding.holding.accountId) ?? null : null}
        type={tradeHolding.type}
        suggestedPrice={(() => {
          const market = marketValueOf(tradeHolding.holding);
          const accountCurrency = tradeHolding.holding.accountId ? accountById.get(tradeHolding.holding.accountId)?.currency : null;
          const settlement = market !== null && accountCurrency ? convertInvestmentValue(market, portfolioCurrency, accountCurrency, fxRates) : null;
          return settlement !== null && tradeHolding.holding.quantity > 0 ? settlement / tradeHolding.holding.quantity : undefined;
        })()}
        onClose={() => setTradeHolding(null)}
      />}
    </div>
  );
}

function MetricCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <Card style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 126 }}>
      <div style={{ width: 38, height: 38, borderRadius: 12, background: T.bg, display: 'grid', placeItems: 'center' }}>{icon}</div>
      <div>
        <div style={{ color: T.dark, fontSize: 26, fontWeight: 850 }}>{value}</div>
        <div style={{ color: T.muted, fontSize: 12, fontWeight: 750 }}>{label}</div>
      </div>
    </Card>
  );
}

function AmountMetricCard({ icon, label, value, currency }: { icon: React.ReactNode; label: string; value: number; currency: string }) {
  return (
    <Card style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 126 }}>
      <div style={{ width: 38, height: 38, borderRadius: 12, background: T.bg, display: 'grid', placeItems: 'center' }}>{icon}</div>
      <div>
        <PrivacyAmount amount={value} currency={currency} style={{ display: 'block', color: T.dark, fontSize: 22, fontWeight: 850 }} />
        <div style={{ color: T.muted, fontSize: 12, fontWeight: 750 }}>{label}</div>
      </div>
    </Card>
  );
}

function EmptyHoldingsCard({ onCreate }: { onCreate: () => void }) {
  return (
    <Card style={{ padding: 24, minHeight: 260, display: 'grid', placeItems: 'center', gridColumn: '1 / -1' }}>
      <div style={{ maxWidth: 430, textAlign: 'center' }}>
        <div style={{ width: 56, height: 56, borderRadius: 16, margin: '0 auto 14px', background: T.accentLight, display: 'grid', placeItems: 'center' }}>
          <LineChart size={26} color={T.accent} />
        </div>
        <div style={{ color: T.dark, fontSize: 18, fontWeight: 850, marginBottom: 6 }}>Brak pozycji w portfelu</div>
        <div style={{ color: T.muted, fontSize: 13, lineHeight: 1.5, marginBottom: 16 }}>Dodaj pierwszą pozycję z kosztem otwarcia. Web zapisze historię inwestycji bez zmiany wolnych środków konta.</div>
        <button onClick={onCreate} style={{ ...primaryButtonStyle, margin: '0 auto' }}>
          <Plus size={16} color="white" /> Dodaj pozycję
        </button>
      </div>
    </Card>
  );
}

function HoldingCard({
  holding,
  marketValue,
  displayCurrency,
  costValue,
  quote,
  onBuy,
  onSell,
  onEdit,
}: {
  holding: InvestmentHolding;
  marketValue: number | null;
  displayCurrency: string;
  costValue: number | null;
  quote?: HoldingQuotes[string];
  onBuy: () => void;
  onSell: () => void;
  onEdit: () => void;
}) {
  const meta = TYPE_META[holding.investmentType];
  return (
    <Card style={{ padding: 16 }}>
      <div style={{ display: 'grid', gap: 10 }}>
        <div style={{ color: T.dark, fontSize: 16, fontWeight: 750, lineHeight: 1.4 }}>{holding.name || holding.symbol}</div>
        <div style={{ color: T.muted, fontSize: 12 }}>{holding.symbol} · {holding.accountName ?? 'Bez konta'} · {meta.label}</div>
        {quote && <QuoteDetails quote={quote} />}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          {marketValue !== null
            ? <PrivacyAmount amount={marketValue} currency={displayCurrency} style={{ color: T.dark, fontSize: 22, fontWeight: 800 }} />
            : <span style={{ color: T.muted }}>{quote ? `Brak kursu ${quote.currency} → ${displayCurrency}` : 'Brak wyceny'}</span>}
          {marketValue !== null && costValue !== null && <PrivacyAmount amount={marketValue - costValue} currency={displayCurrency}
            style={{ color: marketValue - costValue >= 0 ? T.income : T.expense, fontSize: 13, fontWeight: 750 }} />}
        </div>
      </div>
      <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${T.border}`, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div>
          <div style={{ color: T.muted, fontSize: 11, fontWeight: 750 }}>Ilość</div>
          <div style={{ color: T.mid, fontSize: 13, fontWeight: 850 }}><PrivateQuantity value={holding.quantity} /></div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ color: T.muted, fontSize: 11, fontWeight: 750 }}>Koszt jednostki</div>
          <span style={{ color: T.mid, fontSize: 13, fontWeight: 850 }}>{holding.costBasisKnown === false ? 'Koszt nieznany' : <PrivacyAmount amount={holding.unitPrice} currency={holding.originalCostCurrency || holding.purchaseCurrency || holding.currency} />}</span>
        </div>
      </div>
      <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8 }}>
        <button onClick={onBuy} style={{ ...secondaryButtonStyle, color: T.income, background: T.incomeSoft }}>
          <ShoppingCart size={14} /> Kup
        </button>
        <button onClick={onSell} style={{ ...secondaryButtonStyle, color: T.expense, background: T.expenseSoft }}>
          <ArrowUpCircle size={14} /> Sprzedaj
        </button>
        <button aria-label={`Edytuj ${holding.symbol}`} onClick={onEdit} style={iconButtonStyle}>
          <Pencil size={15} />
        </button>
      </div>
    </Card>
  );
}

function chipStyle(active: boolean): React.CSSProperties {
  return {
    height: 34,
    padding: '0 12px',
    borderRadius: 999,
    border: `1px solid ${active ? T.accent : T.border}`,
    background: active ? T.accent : T.card,
    color: active ? 'white' : T.mid,
    fontSize: 13,
    fontWeight: 800,
    whiteSpace: 'nowrap',
  };
}

function InvestmentAccountForm({ baseCurrency, onClose, onSaved }: {
  baseCurrency: string;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const formId = useId();
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState(baseCurrency);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  return <ModalShell title="Twój rachunek inwestycyjny" busy={pending} onClose={onClose}
    footer={<button className={pickerStyles.primary} type="submit" form={formId} disabled={pending}>
      {pending ? 'Zapisywanie…' : 'Utwórz rachunek'}
    </button>}>
    <form id={formId} method="post" className={pickerStyles.form} onSubmit={event => {
      event.preventDefault();
      if (pending || !name.trim() || currency.trim().length < 3) return;
      setError('');
      startTransition(async () => {
        const result = await createAccountAction({ name, currency, type: 'INVESTMENT', balance: 0 });
        if (result.ok && result.id) onSaved(result.id);
        else setError(result.message ?? 'Nie udało się otworzyć rachunku po zapisie.');
      });
    }}>
      <label className={pickerStyles.field}>Nazwa rachunku
        <input name="name" autoFocus required maxLength={120} value={name} onChange={event => setName(event.target.value)} />
      </label>
      <label className={pickerStyles.field}>Waluta rachunku
        <input name="currency" required minLength={3} maxLength={12} value={currency} onChange={event => setCurrency(event.target.value.toUpperCase())} />
      </label>
      <dl className={pickerStyles.summary}><SummaryRow label="Wolne środki na początku"><PrivacyAmount amount={0} currency={currency} /></SummaryRow></dl>
      {error && <p role="alert" className={pickerStyles.warning}>{error}</p>}
    </form>
  </ModalShell>;
}

function HoldingFormModal({
  accounts,
  holdings,
  quotes,
  userId,
  initialAccountId,
  baseCurrency,
  holding,
  onClose,
}: {
  accounts: Account[];
  holdings: InvestmentHolding[];
  quotes: HoldingQuotes;
  userId?: string | null;
  initialAccountId?: string;
  baseCurrency: string;
  holding?: InvestmentHolding;
  onClose: () => void;
}) {
  const formId = useId();
  const router = useRouter();
  const [accountId, setAccountId] = useState<string>(holding?.accountId ?? initialAccountId ?? (accounts.length === 1 ? accounts[0].id : ''));
  const [symbol, setSymbol] = useState(holding?.symbol ?? '');
  const [name, setName] = useState(holding?.name ?? '');
  const [investmentType, setInvestmentType] = useState<InvestmentType>(holding?.investmentType ?? 'STOCK');
  const [quantity, setQuantity] = useState(holding ? String(holding.quantity) : '');
  const [unitPrice, setUnitPrice] = useState(holding && holding.costBasisKnown !== false ? String(holding.unitPrice) : '');
  const [currency, setCurrency] = useState(fallbackCurrency(holding?.originalCostCurrency, holding?.purchaseCurrency, holding?.currency, accounts.find(account => account.id === accountId)?.currency, baseCurrency));
  const [notes, setNotes] = useState(holding?.notes ?? '');
  const [isPending, startTransition] = useTransition();
  const [suggestions, setSuggestions] = useState<InstrumentSuggestion[]>([]);
  const [searchState, setSearchState] = useState<'idle' | 'loading' | 'failed' | 'ready'>('idle');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [searchKind, setSearchKind] = useState<InvestmentSearchKind>('ALL');
  const { data: localCache, remember } = useLocalInstrumentSearch(userId);
  const [searchScope, setSearchScope] = useState<'local' | 'external'>('local');
  const [searchPartial, setSearchPartial] = useState(false);
  const [manualEntry, setManualEntry] = useState(Boolean(holding));
  const [chosenInstrument, setChosenInstrument] = useState<InstrumentSuggestion | null>(null);
  const [formError, setFormError] = useState('');
  const [confirmedMatch, setConfirmedMatch] = useState<string | null>(null);
  const account = accounts.find(item => item.id === accountId);
  const choosingAccount = !account && !holding;
  const matchingHolding = !holding && holdings.find(item => item.accountId === accountId &&
    item.investmentType === investmentType && item.symbol.toUpperCase() === symbol.trim().toUpperCase());
  const selecting = !holding && !manualEntry && !chosenInstrument;
  const local = !searchQuery.trim() || searchState === 'failed';
  const owned = useMemo(() => ownedInstruments(holdings.filter(item => item.accountId === accountId), quotes), [holdings, accountId, quotes]);
  const localResults = useMemo(() => filterLocalInstruments([...(searchQuery.trim() ? suggestions : []), ...localCache.recent, ...owned, ...(searchQuery.trim() ? localCache.catalog : [])], searchQuery, searchKind), [suggestions, localCache, owned, searchQuery, searchKind]);
  const visibleResults = local ? localResults : suggestions;
  // Search runs for a new position only, after the user stopped typing; picking a suggestion
  // clears the list so the picked symbol does not search again.
  useEffect(() => {
    if (choosingAccount || holding || manualEntry || chosenInstrument) return;
    const query = searchQuery.trim();
    let cancelled = false;
    if (query.length < 1) return;
    const timer = setTimeout(() => {
      const input = { query, investmentType: searchKind };
      const request = searchScope === 'external' ? discoverInstrumentsAction(input)
        : searchInstrumentsAction(input).then(items => ({ items, partial: false }));
      request.then(result => { if (!cancelled) { setSuggestions(result.items); remember(result.items); setSearchPartial(result.partial); setSearchState('ready'); } })
        .catch(() => { if (!cancelled) setSearchState('failed'); });
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [choosingAccount, holding, searchQuery, searchKind, searchAttempt, searchScope, manualEntry, chosenInstrument, remember]);

  const pickSuggestion = (suggestion: InstrumentSuggestion) => {
    remember([suggestion], true);
    const nextType: InvestmentType = suggestion.type === 'ETF' ? 'ETF'
      : suggestion.type === 'CRYPTO' ? 'CRYPTO'
      : suggestion.type === 'METAL' ? 'PRECIOUS_METAL'
      : 'STOCK';
    setSymbol(suggestion.symbol);
    setName(suggestion.name || suggestion.symbol);
    setInvestmentType(nextType);
    setChosenInstrument(suggestion);
    setSuggestions([]);
    setSearchState('idle');
    setSearchPartial(false);
    setUnitPrice('');
    setCurrency(fallbackCurrency(suggestion.currency, account?.currency, baseCurrency));
  };
  const quantityValue = Number(quantity);
  const unitPriceValue = Number(unitPrice);
  const costBasisKnown = unitPrice.trim() !== '';
  const openingValue = Number.isFinite(quantityValue) && Number.isFinite(unitPriceValue) ? quantityValue * unitPriceValue : 0;
  const canSubmit = Boolean(accountId && symbol.trim() && name.trim() && Number.isFinite(quantityValue) && quantityValue > 0 && (!costBasisKnown || (Number.isFinite(unitPriceValue) && unitPriceValue >= 0)) && (!matchingHolding || confirmedMatch === matchingHolding.id));

  const submit = () => {
    if (!canSubmit || isPending) return;
    setFormError('');
    startTransition(async () => {
      const payload = {
        id: holding?.id,
        accountId,
        symbol,
        name,
        investmentType,
        listingId: chosenInstrument?.listingId,
        instrumentId: chosenInstrument?.instrumentId,
        isin: chosenInstrument?.isin,
        mic: chosenInstrument?.mic,
        quoteCurrency: chosenInstrument?.currency,
        cryptoId: chosenInstrument?.cryptoId,
        quantity: quantityValue,
        unitPrice: unitPriceValue,
        costBasisKnown,
        currency,
        notes,
      };
      const result = holding
        ? await updateInvestmentHoldingAction(payload)
        : await createInvestmentHoldingAction(payload);

      if (!result.ok) {
        setFormError(result.message);
        return;
      }

      toast.success(result.message);
      onClose();
      router.refresh();
    });
  };

  const remove = () => {
    if (!holding || !window.confirm(`Usunąć pozycję ${holding.symbol} razem z historią operacji?`)) return;

    startTransition(async () => {
      const result = await deleteInvestmentHoldingAction(holding.id);
      if (!result.ok) {
        setFormError(result.message);
        return;
      }

      toast.success(result.message);
      onClose();
      router.refresh();
    });
  };

  if (choosingAccount) return (
    <ModalShell title="Gdzie dodać inwestycję?" onClose={onClose}>
      <div className={pickerStyles.form}>
        {accounts.map(item => <button key={item.id} type="button" className={pickerStyles.accountChoice} onClick={() => {
          setAccountId(item.id);
          if (!chosenInstrument && !unitPrice.trim()) setCurrency(item.currency);
        }}>
          <span className={pickerStyles.mark}><BriefcaseBusiness size={17} /></span>
          <span><strong>{item.name}</strong><small>{item.currency} · <PrivacyAmount amount={item.balance} currency={item.currency} /> wolnych środków</small></span>
          <ArrowRight size={16} aria-hidden="true" />
        </button>)}
      </div>
    </ModalShell>
  );

  return (
    <ModalShell title={holding ? 'Skoryguj stan' : selecting ? 'Wybierz instrument' : manualEntry ? 'Instrument ręczny' : 'Zapisz posiadane jednostki'}
      subtitle={account ? `${account.name} · ${account.currency}` : undefined} onClose={onClose} selection={selecting} busy={isPending}
      headerAction={!holding && accounts.length > 1 && <button type="button" className={`${pickerStyles.link} ${pickerStyles.switchAccount}`}
        disabled={isPending} aria-label="Zmień rachunek" title="Zmień rachunek" onClick={() => {
        setConfirmedMatch(null);
        setAccountId('');
      }}><span>Zmień rachunek</span><ArrowLeftRight size={16} aria-hidden="true" /></button>}
      footer={!selecting && <>
        <button type="submit" form={formId} className={pickerStyles.primary} disabled={isPending}>{isPending ? 'Zapisywanie…' : holding ? 'Zapisz korektę' : 'Zapisz stan'}</button>
        {holding && <button type="button" aria-label="Usuń pozycję" className={pickerStyles.close} onClick={remove} disabled={isPending}><Trash2 size={18} /></button>}
      </>}>
      <form id={formId} method="post" className={pickerStyles.form} onSubmit={event => { event.preventDefault(); if (!selecting) submit(); }}>
        {holding && accounts.length > 1 && <label className={pickerStyles.field}>Rachunek inwestycyjny
          <select name="account" value={accountId} onChange={event => setAccountId(event.target.value)}>
            {accounts.map(item => <option key={item.id} value={item.id}>{item.name} · {item.currency}</option>)}
          </select>
        </label>}
        {!holding && !manualEntry && !chosenInstrument && (
          <label className={pickerStyles.field}>
            Szukaj aktywów
            <input type="search" name="search" enterKeyHint="search" placeholder="Nazwa, ticker lub ISIN" value={searchQuery}
              autoFocus onChange={event => {
                setSearchQuery(event.target.value); setSuggestions([]);
                setSearchScope('local'); setSearchPartial(false);
                setSearchState(event.target.value.trim() ? 'loading' : 'idle');
              }} />
          </label>
        )}
        {chosenInstrument && <div className={pickerStyles.instrument}>
          <span className={pickerStyles.mark} aria-hidden="true">{chosenInstrument.symbol.slice(0, 1)}</span>
          <div className={pickerStyles.instrumentIdentity}>
            <strong>{chosenInstrument.name}</strong>
            <small>{[chosenInstrument.symbol, chosenInstrument.exchange, chosenInstrument.currency].filter(Boolean).join(' · ')}</small>
          </div>
          <button type="button" className={pickerStyles.link} aria-label="Zmień instrument" onClick={() => {
            setChosenInstrument(null); setSearchQuery(''); setSymbol(''); setName(''); setUnitPrice(''); setConfirmedMatch(null); setSearchScope('local'); setSearchPartial(false);
          }}><span className={pickerStyles.changeLong}>Zmień instrument</span><span className={pickerStyles.changeShort} aria-hidden="true">Zmień</span></button>
        </div>}
        {selecting && <>
        <div className={pickerStyles.searchActions}>
          <label className={pickerStyles.field}>Typ aktywów
            <select name="search-type" value={searchKind} onChange={event => {
              setSearchKind(event.target.value as InvestmentSearchKind); setSuggestions([]); setSearchScope('local');
              setSearchPartial(false); setSearchState(searchQuery.trim() ? 'loading' : 'idle');
            }}>
              <option value="ALL">Wszystkie</option><option value="ETF">ETF-y</option>
              <option value="STOCK">Akcje</option><option value="CRYPTO">Krypto</option>
            </select>
          </label>
          <button type="button" className={pickerStyles.link} onClick={() => {
            setSymbol(searchQuery.trim().slice(0, 64).toUpperCase());
            setManualEntry(true);
          }}>Wpisz instrument ręcznie</button>
        </div>
        {searchState === 'loading' && <div role="status">{searchScope === 'external' ? 'Sprawdzam źródła zewnętrzne…' : 'Szukam w katalogu…'}</div>}
        {searchState === 'failed' && <div role="alert">{searchScope === 'external' ? 'Nie udało się poszerzyć wyszukiwania. Dotychczasowe wyniki są nadal dostępne.' : 'Nie udało się wyszukać aktywów.'}
          <button type="button" style={secondaryButtonStyle} onClick={() => { setSearchState('loading'); setSearchAttempt(value => value + 1); }}>Spróbuj ponownie</button>
        </div>}
        {searchState === 'ready' && suggestions.length === 0 && <div role="status">Brak dopasowania. Spróbuj tickera lub ISIN.</div>}
        {local && <div style={{ color: T.muted, fontSize: 13, lineHeight: 1.5 }}>
          <strong style={{ display: 'block', color: T.dark }}>{searchQuery.trim() ? 'Zapisane wyniki' : 'Ostatnio wybrane i posiadane'}</strong>
          {visibleResults.length ? 'Dane dostępne w tej przeglądarce. Sprawdź datę ceny przed wyborem.' : searchQuery.trim() ? 'Brak pasujących zapisanych aktywów. Ponów wyszukiwanie lub wpisz instrument ręcznie.' : 'Wpisz nazwę, ticker lub ISIN, aby znaleźć pierwsze aktywo.'}
        </div>}
        {visibleResults.length > 0 && <InstrumentResults key={`${searchQuery}:${searchKind}:${searchAttempt}:${searchScope}:${local}`} suggestions={visibleResults} onChoose={pickSuggestion} enabled={!local && searchState !== 'loading'} />}
        {searchPartial && <div role="status" style={{ color: T.muted, fontSize: 13 }}>Część źródeł jest niedostępna. Możesz wybrać znaleziony instrument lub spróbować ponownie.</div>}
        {!holding && !chosenInstrument && !manualEntry && searchQuery.trim().length >= 2 && <button type="button"
          disabled={searchState === 'loading'} style={secondaryButtonStyle} onClick={() => {
            setSearchScope('external'); setSearchAttempt(value => value + 1); setSearchState('loading'); setSearchPartial(false);
          }}>Szukaj poza katalogiem</button>}
        </>}
        {manualEntry && !holding && <button type="button" className={pickerStyles.link} onClick={() => setManualEntry(false)}>Wróć do wyszukiwarki</button>}
        {!selecting && <>
          {(manualEntry || holding) && <div className={pickerStyles.columns}>
            <label className={pickerStyles.field}>Symbol<input name="symbol" required maxLength={64} value={symbol} onChange={event => { setSymbol(event.target.value.toUpperCase()); setConfirmedMatch(null); }} /></label>
            <label className={pickerStyles.field}>Nazwa inwestycji<input name="name" required maxLength={160} value={name} onChange={event => setName(event.target.value)} /></label>
          </div>}
          {!chosenInstrument && <label className={pickerStyles.field}>Typ inwestycji
            <select name="investment-type" value={investmentType} onChange={event => { setInvestmentType(event.target.value as InvestmentType); setConfirmedMatch(null); }}>
              {Object.entries(TYPE_META).map(([type, meta]) => <option key={type} value={type}>{meta.label}</option>)}
            </select>
          </label>}
          <div className={pickerStyles.columns}>
            <label className={pickerStyles.field}>{matchingHolding ? 'Dodaję jednostki do stanu' : 'Łącznie posiadam'}
              <input name="quantity" autoFocus={Boolean(chosenInstrument)} type="number" inputMode="decimal" required min={Number.MIN_VALUE} step="any" value={quantity} onChange={event => setQuantity(event.target.value)} />
            </label>
            <div className={`${pickerStyles.field} ${pickerStyles.costField}`}>
              <label htmlFor={`${formId}-price`}>Historyczny koszt jednostki</label>
              <div>
                <input id={`${formId}-price`} name="price" aria-describedby="holding-cost-hint" type="number" inputMode="decimal" min="0" step="any" value={unitPrice} onChange={event => setUnitPrice(event.target.value)} />
                <input name="currency" aria-label="Waluta kosztu" className={pickerStyles.currency} required minLength={3} maxLength={12}
                  aria-describedby="holding-cost-hint" value={currency} onChange={event => { setCurrency(event.target.value.toUpperCase()); setUnitPrice(''); }} />
              </div>
            </div>
          </div>
          <p id="holding-cost-hint" className={pickerStyles.hint}>Koszt z wyciągu możesz uzupełnić później. Po zmianie waluty wpisz go ponownie.</p>
          {matchingHolding && <label className={`${pickerStyles.confirm} ${pickerStyles.confirmTint}`}>
            <input name="confirm-match" type="checkbox" required checked={confirmedMatch === matchingHolding.id} onChange={event => setConfirmedMatch(event.target.checked ? matchingHolding.id : null)} />
            Dodam te jednostki do istniejącej pozycji {matchingHolding.symbol}.
          </label>}
          <dl className={pickerStyles.rows}>
            {matchingHolding && <SummaryRow label="Liczba jednostek po zapisie"><PrivateQuantity value={matchingHolding.quantity + quantityValue} /></SummaryRow>}
            <SummaryRow label={matchingHolding ? 'Koszt dodawanych jednostek' : 'Łączny koszt'}>{costBasisKnown && Number.isFinite(openingValue) ? <PrivacyAmount amount={openingValue} currency={currency} /> : 'Koszt nieznany'}</SummaryRow>
            <SummaryRow label="Rachunek">{account?.currency}</SummaryRow>
          </dl>
          <p className={pickerStyles.note}>Wpływ na wolne środki: <strong>Bez zmian</strong></p>
          <details className={pickerStyles.details}><summary>Notatka opcjonalna</summary>
            <label className={pickerStyles.field}>Notatka inwestycji<input name="notes" maxLength={500} value={notes} onChange={event => setNotes(event.target.value)} /></label>
          </details>
          {formError && <p role="alert" className={pickerStyles.warning}>{formError}</p>}
        </>}
      </form>
    </ModalShell>
  );
}

function TradeModal({ holding, account, type, suggestedPrice, onClose }: { holding: InvestmentHolding; account: Account | null; type: 'BUY' | 'SELL'; suggestedPrice?: number; onClose: () => void }) {
  const formId = useId();
  const router = useRouter();
  const [quantity, setQuantity] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [isPending, startTransition] = useTransition();
  const quantityValue = Number(quantity);
  const unitPriceValue = Number(unitPrice);
  const operationValue = Number.isFinite(quantityValue) && Number.isFinite(unitPriceValue) ? quantityValue * unitPriceValue : 0;
  const freeCash = account?.balance ?? 0;
  const isTooMuch = type === 'SELL' && quantityValue > holding.quantity;
  const isInsufficientCash = type === 'BUY' && operationValue > freeCash + 0.000001;
  const canSubmit = Number.isFinite(quantityValue) && quantityValue > 0 && Number.isFinite(unitPriceValue) && unitPriceValue > 0 && !isTooMuch && !isInsufficientCash && Boolean(account);
  const buy = type === 'BUY';
  const currency = account?.currency ?? holding.currency;
  const title = buy ? `Dokup ${holding.symbol}` : `Sprzedaj ${holding.symbol}`;
  const [formError, setFormError] = useState('');

  const submit = () => {
    if (!canSubmit || isPending) return;
    setFormError('');
    startTransition(async () => {
      const result = await tradeInvestmentHoldingAction({
        holdingId: holding.id,
        type,
        quantity: quantityValue,
        unitPrice: unitPriceValue,
        notes,
      });

      if (!result.ok) {
        setFormError(result.message);
        return;
      }

      toast.success(result.message);
      onClose();
      router.refresh();
    });
  };

  return (
    <ModalShell title={title} subtitle={account ? `${account.name} · ${currency}` : undefined} onClose={onClose} busy={isPending}
      footer={
        <button type="submit" form={formId} disabled={isPending || isTooMuch || isInsufficientCash || !account} className={pickerStyles.primary}>
          {isPending ? 'Zapisywanie…' : buy ? 'Zapisz zakup' : 'Zapisz sprzedaż'}
        </button>
      }>
      <form id={formId} method="post" className={pickerStyles.form} onSubmit={event => { event.preventDefault(); submit(); }}>
        <div className={pickerStyles.instrument}>
          <span className={pickerStyles.mark} aria-hidden="true">{holding.symbol.slice(0, 1)}</span>
          <div><strong>{holding.name}</strong><small>{holding.symbol} · {TYPE_META[holding.investmentType].label}</small></div>
        </div>
        <div className={pickerStyles.columns}>
          <label className={pickerStyles.field}>{buy ? 'Kupuję jednostki' : 'Sprzedaję jednostki'}
            <input name="quantity" type="number" inputMode="decimal" min={Number.MIN_VALUE} step="any" required value={quantity} onChange={event => setQuantity(event.target.value)}
              aria-describedby={isTooMuch ? 'trade-error' : 'trade-available'} aria-invalid={isTooMuch || undefined} />
          </label>
          <label className={pickerStyles.field}>Cena z transakcji · {currency}
            <input name="price" type="number" inputMode="decimal" min="0.00000001" step="any" required value={unitPrice} onChange={event => setUnitPrice(event.target.value)}
              aria-describedby={isInsufficientCash ? 'trade-error' : suggestedPrice === undefined ? undefined : 'trade-quote'} aria-invalid={isInsufficientCash || undefined} />
          </label>
        </div>
        <div id="trade-available" className={pickerStyles.hint}>
          Posiadasz <PrivateQuantity value={holding.quantity} /> jedn.
          {!buy && <button type="button" className={pickerStyles.link} onClick={() => setQuantity(String(holding.quantity))}>Wszystkie</button>}
        </div>
        {suggestedPrice !== undefined && <p id="trade-quote" className={pickerStyles.hint}>Cena rynkowa w walucie rachunku: <PrivacyAmount amount={suggestedPrice} currency={currency} />. Wpisz cenę z potwierdzenia brokera.</p>}
        {!account && <p role="alert" className={pickerStyles.warning}>Nie znaleziono aktywnego rachunku dla tej pozycji.</p>}
        <dl className={pickerStyles.rows}>
          <SummaryRow label={buy ? 'Obciążenie rachunku' : 'Wpływ na rachunek'}><PrivacyAmount amount={operationValue} currency={currency} /></SummaryRow>
          {!isTooMuch && !isInsufficientCash && <>
            <SummaryRow label="Dostępne wolne środki"><PrivacyAmount amount={freeCash} currency={currency} /></SummaryRow>
            <SummaryRow label="Wolne środki po zapisie"><PrivacyAmount amount={freeCash + (buy ? -operationValue : operationValue)} currency={currency} /></SummaryRow>
            <SummaryRow label="Jednostki po zapisie"><PrivateQuantity value={holding.quantity + (buy ? quantityValue : -quantityValue)} /></SummaryRow>
          </>}
        </dl>
        {isInsufficientCash && <p id="trade-error" role="alert" className={pickerStyles.warning}>Brakuje <PrivacyAmount amount={operationValue - freeCash} currency={currency} />  na tym rachunku. Dostępne środki: <PrivacyAmount amount={freeCash} currency={currency} />.</p>}
        {isTooMuch && <p id="trade-error" role="alert" className={pickerStyles.warning}>Możesz sprzedać najwyżej <PrivateQuantity value={holding.quantity} /> jedn.</p>}
        <details className={pickerStyles.details}><summary>Notatka opcjonalna</summary>
          <label className={pickerStyles.field}>Notatka operacji<input name="notes" maxLength={500} value={notes} onChange={event => setNotes(event.target.value)} /></label>
        </details>
        {formError && <p role="alert" className={pickerStyles.warning}>{formError}</p>}
      </form>
    </ModalShell>
  );
}

function SummaryRow({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

function ModalShell({ title, subtitle, onClose, children, headerAction, footer, selection = false, busy = false }: {
  title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; headerAction?: React.ReactNode; footer?: React.ReactNode;
  selection?: boolean; busy?: boolean;
}) {
  const [returnFocus] = useState(() => typeof document === 'undefined' ? null : document.activeElement);
  return (
    <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={pickerStyles.overlay} />
        <Dialog.Content className={`${pickerStyles.card} ${selection ? pickerStyles.picker : ''}`} aria-describedby={undefined}
          onCloseAutoFocus={event => {
            event.preventDefault();
            if (returnFocus instanceof HTMLElement && returnFocus.isConnected) returnFocus.focus();
          }}>
          <header className={pickerStyles.header}>
            <p title={subtitle}><span className={pickerStyles.brand}>Suma</span><span aria-hidden="true"> / </span>{subtitle ?? 'Inwestycje'}</p>
            {headerAction}
            <Dialog.Close className={pickerStyles.close} disabled={busy} aria-label="Zamknij"><X size={18} /></Dialog.Close>
          </header>
          <div className={pickerStyles.body}>
            <Dialog.Title className={pickerStyles.title}>{title}</Dialog.Title>
            {children}
          </div>
          {footer && <div className={pickerStyles.footer}>{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const primaryButtonStyle: React.CSSProperties = {
  height: 38,
  padding: '0 14px',
  borderRadius: 12,
  border: 'none',
  background: T.accent,
  color: 'white',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  fontSize: 13,
  fontWeight: 850,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const secondaryButtonStyle: React.CSSProperties = {
  height: 34,
  borderRadius: 10,
  border: 'none',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  fontSize: 12,
  fontWeight: 850,
  cursor: 'pointer',
};

const iconButtonStyle: React.CSSProperties = {
  width: 34,
  height: 34,
  borderRadius: 10,
  border: `1px solid ${T.border}`,
  background: T.card,
  color: T.mid,
  display: 'grid',
  placeItems: 'center',
  cursor: 'pointer',
};
