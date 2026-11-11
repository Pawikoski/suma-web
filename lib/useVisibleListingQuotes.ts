'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { fetchListingQuotesAction } from '@/app/actions/prices';
import type { InstrumentSuggestion } from '@/lib/api';
import type { ListingQuote } from '@/lib/schemas/investment-discovery';

/** A search-result instance owns its queue; unmounting invalidates late responses. */
export function useVisibleListingQuotes(items: InstrumentSuggestion[], enabled: boolean, root: RefObject<HTMLDivElement | null>) {
  const retryRef = useRef<(id: string) => void>(() => {});
  const [quotes, setQuotes] = useState<Record<string, ListingQuote>>({});
  const [loading, setLoading] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!enabled || !root.current || typeof IntersectionObserver === 'undefined') return;
    let disposed = false;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const visible = new Set<string>();
    const attempted = new Set<string>();
    const failures = new Set<string>();
    const valid = new Set(items.map(item => item.listingId).filter(Boolean));
    const visibilityTimers = new Map<string, ReturnType<typeof setTimeout>>();
    const schedule = () => {
      if (!disposed && !running && !timer) timer = setTimeout(() => { timer = undefined; void drain(); }, 80);
    };
    async function drain() {
      const ids = [...visible].filter(id => !attempted.has(id)).slice(0, 10);
      if (disposed || running || ids.length === 0) return;
      running = true;
      ids.forEach(id => attempted.add(id));
      setLoading(new Set(ids));
      try {
        const page = await fetchListingQuotesAction(ids);
        if (disposed) return;
        const updates: Record<string, ListingQuote> = {};
        for (const id of ids) {
          const listing = page.items.find(item => item.listing_id === id);
          if (listing?.quote) updates[id] = listing.quote;
          if (!listing || (!listing.quote && ['disabled', 'budget_exhausted', 'provider_unavailable', 'unavailable'].includes(page.status))) failures.add(id);
        }
        // Only price metadata changes; provider responses cannot change the selected identity.
        setQuotes(current => ({ ...current, ...updates }));
      } catch {
        if (!disposed) ids.forEach(id => failures.add(id));
      } finally {
        running = false;
        if (!disposed) {
          setLoading(new Set());
          setFailed(new Set(failures));
          schedule();
        }
      }
    }
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.listingId;
        if (!id || !valid.has(id)) continue;
        clearTimeout(visibilityTimers.get(id));
        visibilityTimers.delete(id);
        if (entry.isIntersecting && entry.intersectionRatio >= 0.1) {
          visibilityTimers.set(id, setTimeout(() => {
            visibilityTimers.delete(id);
            visible.add(id);
            schedule();
          }, 150));
        } else visible.delete(id);
      }
    }, { threshold: 0.1 }); // The browser intersects all clipping ancestors, including the modal.
    root.current.querySelectorAll('[data-listing-id]').forEach(node => observer.observe(node));
    retryRef.current = id => {
      if (!failures.delete(id) || disposed) return;
      attempted.delete(id);
      visible.add(id);
      setFailed(new Set(failures));
      schedule();
    };
    return () => {
      disposed = true;
      observer.disconnect();
      clearTimeout(timer);
      visibilityTimers.forEach(clearTimeout);
      retryRef.current = () => {};
    };
  }, [items, enabled, root]);

  return { quotes, loading, failed, retry: (id: string) => retryRef.current(id) };
}
