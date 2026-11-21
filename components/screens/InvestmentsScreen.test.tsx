import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import InvestmentsScreen from './InvestmentsScreen';
import { useSumaUiStore } from '@/lib/stores/ui-store';
import { emptySearchCache, updateSearchCache, writeSearchCache } from '@/lib/investment-local-search';

vi.mock('next/navigation', () => ({
  usePathname: () => '/investments',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock('@/app/actions/sync', () => ({
  createAccountAction: vi.fn(),
  createInvestmentHoldingAction: vi.fn(),
  deleteInvestmentHoldingAction: vi.fn(),
  tradeInvestmentHoldingAction: vi.fn(),
  updateInvestmentHoldingAction: vi.fn(),
}));

vi.mock('@/lib/useActiveMonthData', () => ({
  useActiveMonthData: vi.fn(),
}));

vi.mock('@/app/actions/prices', () => ({
  fetchHoldingQuotesAction: vi.fn(),
  searchInstrumentsAction: vi.fn(),
  discoverInstrumentsAction: vi.fn(),
  fetchListingQuotesAction: vi.fn().mockResolvedValue({ items: [], status: 'cached' }),
}));

const fxState = vi.hoisted(() => ({ effectiveDate: null as string | null, userId: 'profile-one' }));
vi.mock('@/lib/AppDataContext', () => ({
  useAppData: () => ({ userId: fxState.userId, fxRates: { base: 'PLN', rates: { USD: 4 }, effectiveDate: fxState.effectiveDate } }),
}));

import { useActiveMonthData } from '@/lib/useActiveMonthData';
import { fetchHoldingQuotesAction, searchInstrumentsAction, discoverInstrumentsAction } from '@/app/actions/prices';

const mockedUseActiveMonthData = vi.mocked(useActiveMonthData);
const mockedFetchQuotes = vi.mocked(fetchHoldingQuotesAction);
const mockedSearch = vi.mocked(searchInstrumentsAction);

beforeEach(() => { localStorage.clear(); fxState.userId = 'profile-one'; fxState.effectiveDate = null; useSumaUiStore.setState({ privacyMode: false }); });

const account = {
  id: 'acc-invest',
  name: 'Broker',
  type: 'Inwestycje',
  rawType: 'INVESTMENT',
  balance: 100,
  currency: 'PLN',
  color: '#8B5CF6',
  color2: '#C4B5FD',
  icon: 'ShowChart',
  category: 'BASIC',
  sortOrder: 1,
  includeInNetWorth: true,
  notes: null,
  liabilityKind: null,
  creditLimit: null,
  statementDay: null,
  paymentDueDay: null,
  liabilityPrincipal: null,
  liabilityMonthlyPayment: null,
  paymentAccountId: null,
  creditCardLast4: null,
  creditCardTheme: null,
  updatedAt: '2026-05-10T10:00:00Z',
  deletedAt: null,
  version: 1,
};

const holding = {
  id: 'holding-aapl',
  accountId: 'acc-invest',
  accountName: 'Broker',
  symbol: 'AAPL',
  name: 'Apple',
  investmentType: 'STOCK',
  quantity: 2,
  unitPrice: 100,
  value: 200,
  currency: 'PLN',
  purchaseCurrency: 'PLN',
  notes: '',
  transactions: [
    {
      id: 'tx-open',
      holdingId: 'holding-aapl',
      type: 'BUY',
      quantity: 2,
      unitPrice: 100,
      currency: 'PLN',
      date: '2026-05-10',
      notes: '',
      updatedAt: '2026-05-10T10:00:00Z',
      deletedAt: null,
      version: 1,
    },
  ],
  updatedAt: '2026-05-10T10:00:00Z',
  deletedAt: null,
  version: 1,
};

function mockPortfolioData(overrides: Record<string, unknown> = {}) {
  mockedUseActiveMonthData.mockReturnValue({
    accounts: [account],
    categories: [],
    transactions: [],
    allTransactions: [],
    recurringTransactions: [],
    investmentHoldings: [holding],
    accountInterest: [],
    accountBudgets: [],
    settlements: [],
    overallBudget: null,
    overallBudgetRecord: null,
    yearMonth: '2026-05',
    syncError: null,
    userEmail: 'root@root.com',
    activeMonth: '2026-05',
    setActiveMonthParam: vi.fn(),
    availableMonths: ['2026-05'],
    baseCurrency: 'PLN',
    ...overrides,
  } as never);
}

describe('InvestmentsScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedFetchQuotes.mockResolvedValue({});
    mockedSearch.mockResolvedValue([]);
    mockPortfolioData();
  });

  it('asks for a destination when all accounts are shown and two portfolios are available', async () => {
    const user = userEvent.setup();
    mockPortfolioData({ accounts: [account, { ...account, id: 'euro-account', currency: 'EUR', name: 'Broker EUR' }] });
    render(<InvestmentsScreen />);

    await user.click(screen.getByRole('button', { name: 'Dodaj inwestycję' }));
    expect(screen.getByRole('dialog', { name: 'Gdzie dodać inwestycję?' })).toBeVisible();
    expect(screen.queryByLabelText('Szukaj aktywów')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Broker EUR/ }));
    expect(screen.getByRole('dialog', { name: 'Wybierz instrument' })).toHaveTextContent('Broker EUR · EUR');
    expect(screen.queryByText('Posiadana pozycja bez potwierdzonego notowania')).not.toBeInTheDocument();
  });

  it('keeps an entered historical cost in its currency when changing the destination account', async () => {
    const user = userEvent.setup();
    mockPortfolioData({ accounts: [account, { ...account, id: 'euro-account', currency: 'EUR', name: 'Broker EUR' }] });
    render(<InvestmentsScreen />);

    await user.click(screen.getByRole('button', { name: 'Dodaj inwestycję' }));
    await user.click(screen.getByRole('button', { name: /^Broker\s*PLN/ }));
    await user.click(screen.getByRole('button', { name: 'Wpisz instrument ręcznie' }));
    await user.type(screen.getByLabelText(/Historyczny koszt jednostki/), '105');
    await user.click(screen.getByRole('button', { name: 'Zmień rachunek' }));
    await user.click(screen.getByRole('button', { name: /^Broker EUR/ }));
    expect(screen.getByLabelText('Waluta kosztu')).toHaveValue('PLN');
    expect(screen.getByLabelText(/Historyczny koszt jednostki/)).toHaveValue(105);
  });

  it('starts with owned positions without a search request and separates selection from financial fields', async () => {
    const user = userEvent.setup();
    render(<InvestmentsScreen />);
    await user.click(screen.getAllByRole('button', { name: 'Dodaj inwestycję' })[0]);
    expect(screen.getByRole('dialog', { name: 'Wybierz instrument' })).toBeVisible();
    expect(screen.getByText('Ostatnio wybrane i posiadane')).toBeVisible();
    expect(screen.getByText('Posiadana pozycja bez potwierdzonego notowania')).toBeVisible();
    expect(screen.queryByLabelText('Łącznie posiadam')).not.toBeInTheDocument();
    expect(mockedSearch).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Apple/ }));
    expect(screen.getByLabelText(/Łącznie posiadam|Dodaję jednostki do stanu/)).toHaveValue(null);
    expect(screen.getByLabelText(/Historyczny koszt jednostki/)).toHaveValue(null);
  });

  it('retains confirmed recent choices across reopening and supports selection during an API outage', async () => {
    const user = userEvent.setup();
    mockPortfolioData({ investmentHoldings: [] });
    const item = { instrumentId:'11111111-1111-4111-8111-111111111111', listingId:'22222222-2222-4222-8222-222222222222',
      symbol:'VWCE.DE', name:'Vanguard saved', exchange:'Xetra', currency:'EUR', type:'ETF' };
    mockedSearch.mockResolvedValueOnce([item]);
    render(<InvestmentsScreen />);
    await user.click(screen.getAllByRole('button', { name: 'Dodaj inwestycję' })[0]);
    await user.type(screen.getByLabelText('Szukaj aktywów'), 'VWCE');
    await user.click(await screen.findByRole('button', { name: /Vanguard saved/ }));
    await user.click(screen.getByRole('button', { name:'Zamknij' }));
    await user.click(screen.getAllByRole('button', { name: 'Dodaj inwestycję' })[0]);
    expect(await screen.findByRole('button', { name: /Vanguard saved/ })).toBeVisible();
    expect(mockedSearch).toHaveBeenCalledTimes(1);
    mockedSearch.mockRejectedValueOnce(new Error('offline'));
    await user.type(screen.getByLabelText('Szukaj aktywów'), 'VWCE');
    await screen.findByText('Zapisane wyniki');
    expect(screen.getByRole('button', { name:'Spróbuj ponownie' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Vanguard saved/ }));
    expect(screen.getByText('VWCE.DE · Xetra · EUR')).toBeVisible();
    expect(screen.getByLabelText(/Historyczny koszt jednostki/)).toHaveValue(null);
  });

  it('never flashes the previous profile choices when the authenticated profile changes', async () => {
    const item = { instrumentId:'11111111-1111-4111-8111-111111111111', listingId:'22222222-2222-4222-8222-222222222222',
      symbol:'VWCE.DE', name:'Profile one choice', exchange:'Xetra', currency:'EUR', type:'ETF' };
    writeSearchCache('profile-one',updateSearchCache(emptySearchCache(),[item],true));
    const user = userEvent.setup();
    mockPortfolioData({ investmentHoldings: [] });
    const view = render(<InvestmentsScreen />);
    await user.click(screen.getAllByRole('button', { name: 'Dodaj inwestycję' })[0]);
    await screen.findByRole('button', { name: /Profile one choice/ });
    fxState.userId = 'profile-two';
    view.rerender(<InvestmentsScreen />);
    expect(screen.queryByRole('button', { name: /Profile one choice/ })).not.toBeInTheDocument();
    expect(mockedSearch).not.toHaveBeenCalled();
  });

  it('ignores a late response after the query changes', async () => {
    const user = userEvent.setup();
    mockPortfolioData({ investmentHoldings: [] });
    let finish!: (items: Awaited<ReturnType<typeof searchInstrumentsAction>>) => void;
    mockedSearch.mockReturnValueOnce(new Promise(resolve => { finish = resolve; })).mockResolvedValue([
      { symbol:'VWCE.DE',name:'Current Vanguard',exchange:'Xetra',currency:'EUR',type:'ETF' },
    ]);
    render(<InvestmentsScreen />);
    await user.click(screen.getAllByRole('button', { name: 'Dodaj inwestycję' })[0]);
    await user.type(screen.getByLabelText('Szukaj aktywów'), 'AAPL');
    await waitFor(() => expect(mockedSearch).toHaveBeenCalledWith({ query:'AAPL',investmentType:'ALL' }));
    await user.clear(screen.getByLabelText('Szukaj aktywów'));
    await user.type(screen.getByLabelText('Szukaj aktywów'), 'VWCE');
    await screen.findByRole('button', { name:/Current Vanguard/ });
    await act(async () => finish([{symbol:'AAPL',name:'Old Apple',exchange:'NASDAQ',currency:'USD',type:'EQUITY'}]));
    expect(screen.queryByRole('button', { name:/Old Apple/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name:/Current Vanguard/ })).toBeVisible();
  });

  it('includes cash in allocation and removes shares and quantities in privacy mode', async () => {
    mockedFetchQuotes.mockResolvedValue({ 'market:AAPL': { price: 75, currency: 'USD' } });
    const view = render(<InvestmentsScreen />);
    const allocation = within(screen.getByLabelText('Udziały portfela'));
    expect(await allocation.findByText('85,7%')).toBeVisible();
    expect(allocation.getByText('14,3%')).toBeVisible();
    expect(allocation.getByText('Wolne środki')).toBeVisible();
    useSumaUiStore.setState({ privacyMode: true });
    view.rerender(<InvestmentsScreen />);
    expect(allocation.getByText('Struktura ukryta')).toBeVisible();
    expect(allocation.queryByText(/%/)).not.toBeInTheDocument();
    expect(screen.queryByText(String(holding.quantity))).not.toBeInTheDocument();
    expect(screen.queryByText('600,00 zł')).not.toBeInTheDocument();
  });

  it('values a position at its live quote and shows the result against cost', async () => {
    mockedFetchQuotes.mockResolvedValue({ 'market:AAPL': { price: 75, currency: 'USD' } });
    render(<InvestmentsScreen />);

    // 2 x 75 USD x 4 = 600 zł instead of the 200 zł cost
    expect((await screen.findAllByText('600,00 zł')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('400,00 zł').length).toBeGreaterThan(0);
    expect(mockedFetchQuotes).toHaveBeenCalledWith({
      holdings: [{ investmentType: 'STOCK', symbol: 'AAPL' }],
      currency: 'PLN',
    });
  });

  it('shows a closing session separately from download time', async () => {
    mockedFetchQuotes.mockResolvedValue({ 'market:AAPL': { price: 75, currency: 'USD', source: 'marketstack',
      as_of: '2026-11-09T00:00:00Z', fetched_at: '2026-11-10T18:58:00Z', price_kind: 'close', freshness: 'eod' } });
    render(<InvestmentsScreen />);
    expect(await screen.findByText(/Zamknięcie · 9 lis.*Marketstack/)).toBeVisible();
    expect(screen.queryByText(/Pobrano/)).not.toBeInTheDocument();
  });

  it('marks missing quotes without substituting purchase cost', async () => {
    render(<InvestmentsScreen />);

    expect(await screen.findByText('Znana część portfela')).toBeVisible();
    expect(screen.getByText(/Wynik niedostępny/)).toBeVisible();
    expect(screen.getByText('Brak wyceny')).toBeVisible();
    expect(screen.queryByText(/wg kosztu/)).not.toBeInTheDocument();
  });

  it.each([null, '2000-05-22'])('shows the FX source date only when conversion is used (%s)', async (sourceDate) => {
    fxState.effectiveDate = sourceDate;
    mockPortfolioData();
    mockedFetchQuotes.mockResolvedValue({ 'market:AAPL': { price: 150, currency: 'USD', as_of: '2026-11-11T02:40:00Z' } });
    render(<InvestmentsScreen />);
    expect(await screen.findByText(sourceDate ? 'Starsze kursy NBP · 2000-05-22' : 'Data kursów walut nieznana')).toBeVisible();
  });

  it('shows total value, invested value, and free cash separately', () => {
    render(<InvestmentsScreen />);

    expect(screen.getByText('Znana część portfela')).toBeVisible();
    expect(screen.getByText('Pozycje inwestycyjne')).toBeVisible();
    expect(screen.getAllByText('Wolne środki')[0]).toBeVisible();
    expect(screen.queryByText('300,00 zł')).not.toBeInTheDocument();
    expect(screen.queryByText('200,00 zł')).not.toBeInTheDocument();
    expect(screen.getAllByText('100,00 zł').length).toBeGreaterThan(0);
  });

  it('blocks buy operations above available free cash in the UI', async () => {
    const user = userEvent.setup();
    render(<InvestmentsScreen />);

    await user.click(screen.getByRole('button', { name: 'Kup' }));
    await user.clear(screen.getByLabelText('Kupuję jednostki'));
    await user.type(screen.getByLabelText('Kupuję jednostki'), '2');
    expect(screen.getByLabelText('Cena z transakcji · PLN')).toHaveValue(null);
    await user.type(screen.getByLabelText('Cena z transakcji · PLN'), '100');

    expect(screen.getByRole('alert')).toHaveTextContent('Brakuje 100,00 zł');
    expect(screen.getByRole('button', { name: 'Zapisz zakup' })).toBeDisabled();
  });

  it('explains that opening a holding does not spend free cash', async () => {
    const user = userEvent.setup();
    mockPortfolioData({ investmentHoldings: [] });
    render(<InvestmentsScreen />);

    await user.click(screen.getAllByRole('button', { name: 'Dodaj inwestycję' })[0]);

    expect(screen.queryByLabelText('Łącznie posiadam')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Wpisz instrument ręcznie' }));
    expect(screen.getByText('Bez zmian')).toBeVisible();
  });

  it('searches instruments while typing and fills the position from the picked one', async () => {
    const user = userEvent.setup();
    mockPortfolioData({ investmentHoldings: [] });
    mockedSearch.mockResolvedValue([
      { symbol: 'IWDA.L', name: 'iShares Core MSCI World UCITS ETF', exchange: 'London', currency: 'USD', type: 'ETF' },
    ]);
    mockedFetchQuotes.mockResolvedValue({ 'market:IWDA.L': { price: 150, currency: 'USD' } });
    render(<InvestmentsScreen />);

    await user.click(screen.getAllByRole('button', { name: 'Dodaj inwestycję' })[0]);
    await user.type(screen.getByLabelText('Szukaj aktywów'), 'iwda');
    await user.click(await screen.findByRole('button', { name: /iShares Core MSCI World/ }));

    expect(screen.getByText('IWDA.L · London · USD')).toBeVisible();
    expect(screen.getByLabelText('Waluta kosztu')).toHaveValue('USD');
    // A current quote must not become a historical purchase cost.
    expect(screen.getByLabelText(/Historyczny koszt jednostki/)).toHaveValue(null);
    await user.type(screen.getByLabelText(/Historyczny koszt jednostki/), '481.50');
    expect(screen.getByLabelText(/Historyczny koszt jednostki/)).toHaveValue(481.5);
    expect(mockedSearch).toHaveBeenCalledWith({ query: 'iwda', investmentType: 'ALL' });
  });

  it('starts creation of a first investment account from the empty portfolio', async () => {
    const user = userEvent.setup();
    mockPortfolioData({ accounts: [], investmentHoldings: [] });
    render(<InvestmentsScreen />);

    expect(screen.getByRole('heading', { name: 'Brak kont inwestycyjnych' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Dodaj rachunek inwestycyjny' }));
    expect(screen.getByRole('dialog', { name: 'Twój rachunek inwestycyjny' })).toBeVisible();
    expect(screen.getByLabelText('Waluta rachunku')).toHaveValue('PLN');
  });

  it.each([null, '2026-11-11T02:40:00Z'])('labels crypto search quotes without inventing a closing session (%s)', async (asOf) => {
    const user = userEvent.setup();
    mockPortfolioData({ investmentHoldings: [] });
    mockedSearch.mockResolvedValue([{ symbol: 'bitcoin', name: 'Bitcoin', exchange: '', currency: 'USD', type: 'CRYPTO',
      quote: { price: '123.45', currency: 'USD', price_unit: 'USD', source: 'coingecko', price_kind: 'last',
        freshness: asOf ? 'delayed' : 'unknown', as_of: asOf, fetched_at: '2026-11-11T02:41:00Z' } }]);
    render(<InvestmentsScreen />);
    await user.click(screen.getAllByRole('button', { name: 'Dodaj inwestycję' })[0]);
    await user.type(screen.getByLabelText('Szukaj aktywów'), 'bitcoin');
    expect(await screen.findByText(asOf ? /Notowanie · .*CoinGecko/ : /Pobrano · .*Data notowania nieznana/)).toBeVisible();
    expect(screen.queryByText(/Zamknięcie/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Bitcoin/ }));
    expect(screen.getByLabelText(/Historyczny koszt jednostki/)).toHaveValue(null);
  });

  it('keeps a typo query visible and labels a similar-name suggestion before selection', async () => {
    const user = userEvent.setup();
    mockPortfolioData({ investmentHoldings: [] });
    mockedSearch.mockResolvedValue([{ symbol: 'AAPL', name: 'Apple Inc.', exchange: 'NASDAQ', currency: 'USD', type: 'EQUITY',
      matchReason: 'similar_name' }]);
    render(<InvestmentsScreen />);
    await user.click(screen.getAllByRole('button', { name: 'Dodaj inwestycję' })[0]);
    await user.type(screen.getByLabelText('Szukaj aktywów'), 'Aplpe');
    expect(await screen.findByText('Podobna nazwa — sprawdź, czy to właściwe aktywo')).toBeVisible();
    expect(screen.getByLabelText('Szukaj aktywów')).toHaveValue('Aplpe');
    expect(screen.queryByLabelText('Cena jednostki')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Apple Inc/ }));
    expect(screen.getByText('AAPL · NASDAQ · USD')).toBeVisible();
  });

  it('retries a failed search and can replace a selected instrument with a new query', async () => {
    const user = userEvent.setup();
    mockPortfolioData({ investmentHoldings: [] });
    mockedSearch.mockRejectedValueOnce(new Error('Offline')).mockResolvedValue([
      { symbol: 'VWCE.DE', name: 'Vanguard All-World', exchange: 'Xetra', currency: 'EUR', type: 'ETF' },
    ]);
    render(<InvestmentsScreen />);
    await user.click(screen.getAllByRole('button', { name: 'Dodaj inwestycję' })[0]);
    await user.type(screen.getByLabelText('Szukaj aktywów'), 'VWCE');
    await user.click(await screen.findByRole('button', { name: 'Spróbuj ponownie' }));
    await user.click(await screen.findByRole('button', { name: /Vanguard All-World/ }));
    await user.click(screen.getByRole('button', { name: 'Zmień instrument' }));
    await user.type(screen.getByLabelText('Szukaj aktywów'), 'SXR8');
    await screen.findByRole('button', { name: /Vanguard All-World/ });
    expect(mockedSearch).toHaveBeenLastCalledWith({ query: 'SXR8', investmentType: 'ALL' });
    expect(screen.queryByLabelText('Cena jednostki')).not.toBeInTheDocument();
  });

  it('groups confirmed identities and shows another exchange only on request', async () => {
    const user = userEvent.setup();
    mockPortfolioData({ investmentHoldings: [] });
    mockedSearch.mockResolvedValue([
      { instrumentId: 'same-share-class', symbol: 'VWCE.DE', name: 'Vanguard All-World', exchange: 'Xetra', currency: 'EUR', type: 'ETF' },
      { instrumentId: 'same-share-class', symbol: 'VWCE.AS', name: 'Vanguard All-World', exchange: 'Amsterdam', currency: 'EUR', type: 'ETF' },
    ]);
    render(<InvestmentsScreen />);
    await user.click(screen.getAllByRole('button', { name: 'Dodaj inwestycję' })[0]);
    await user.type(screen.getByLabelText('Szukaj aktywów'), 'VWCE');
    await screen.findByRole('button', { name: /Xetra/ });
    expect(screen.getAllByText('Vanguard All-World')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Amsterdam/ })).not.toBeVisible();
    await user.click(screen.getByText('Inne giełdy (1)'));
    await user.click(screen.getByRole('button', { name: /Amsterdam/ }));
    expect(screen.getByText('VWCE.AS · Amsterdam · EUR')).toBeVisible();
  });

  it('contacts external search only on request and preserves results if it fails', async () => {
    const user = userEvent.setup();
    mockPortfolioData({ investmentHoldings: [] });
    mockedSearch.mockResolvedValue([{ symbol: 'VWCE.DE', name: 'Vanguard All-World', exchange: 'Xetra', currency: 'EUR', type: 'ETF' }]);
    vi.mocked(discoverInstrumentsAction).mockRejectedValueOnce(new Error('Provider unavailable'));
    render(<InvestmentsScreen />);
    await user.click(screen.getAllByRole('button', { name: 'Dodaj inwestycję' })[0]);
    await user.type(screen.getByLabelText('Szukaj aktywów'), 'VWCE');
    await screen.findByRole('button', { name: /Vanguard All-World/ });
    expect(discoverInstrumentsAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Szukaj poza katalogiem' }));
    expect(await screen.findByText(/Nie udało się poszerzyć/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Vanguard All-World/ }));
    expect(screen.getByText('VWCE.DE · Xetra · EUR')).toBeVisible();
  });
});
