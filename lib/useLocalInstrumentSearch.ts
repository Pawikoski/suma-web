'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { InstrumentSuggestion } from '@/lib/api';
import { emptySearchCache, readSearchCache, updateSearchCache, writeSearchCache } from './investment-local-search';

export function useLocalInstrumentSearch(userId?: string | null) {
  const [state, setState] = useState(() => ({ userId, data: emptySearchCache() }));
  const current = useRef(state);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) {
      const next = { userId, data: readSearchCache(userId) };
      current.current = next; setState(next);
    } });
    return () => { cancelled = true; };
  }, [userId]);
  const remember = useCallback((items: InstrumentSuggestion[], recent = false) => {
    const data = updateSearchCache(current.current.userId === userId ? current.current.data : emptySearchCache(), items, recent);
    writeSearchCache(userId, data);
    current.current = { userId, data }; setState({ userId, data });
  }, [userId]);
  return { data: state.userId === userId ? state.data : emptySearchCache(), remember };
}
