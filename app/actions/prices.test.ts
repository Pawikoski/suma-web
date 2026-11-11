import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('@/lib/api',()=>({fetchAssetQuotes:vi.fn(),fetchInstrumentSuggestions:vi.fn().mockResolvedValue([]),discoverInstrumentSuggestions:vi.fn().mockResolvedValue({items:[],partial:false}),fetchListingQuotes:vi.fn()}));
import { fetchInstrumentSuggestions, discoverInstrumentSuggestions } from '@/lib/api';
import { searchInstrumentsAction, discoverInstrumentsAction } from './prices';
beforeEach(()=>vi.clearAllMocks());
it.each([['ALL',''],['ETF','ETF'],['STOCK','EQUITY'],['CRYPTO','CRYPTO']])('passes the %s filter to the same catalog and discovery contract',async(investmentType,kind)=>{
  await searchInstrumentsAction({query:'VWCE',investmentType});
  expect(fetchInstrumentSuggestions).toHaveBeenCalledWith('VWCE',kind);
  await discoverInstrumentsAction({query:'VWCE',investmentType});
  expect(discoverInstrumentSuggestions).toHaveBeenCalledWith('VWCE',kind);
});
it('does not send an empty query and supports a single-character ticker',async()=>{
  await searchInstrumentsAction({query:' ',investmentType:'ALL'});
  expect(fetchInstrumentSuggestions).not.toHaveBeenCalled();
  await searchInstrumentsAction({query:'F',investmentType:'STOCK'});
  expect(fetchInstrumentSuggestions).toHaveBeenCalledWith('F','EQUITY');
});
