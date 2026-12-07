'use client';

import { useEffect, useState } from 'react';
import { type RetentionFilters, type RetentionReport } from '@/lib/api/retention';
import { loadCalendarRetention, retentionFiltersFromUrl } from '@/lib/retention-report';

type Load = { filters: RetentionFilters; report?: RetentionReport; historyUnavailable?: boolean; includesHistoricalCohorts?: boolean; error?: string };

export function useRetentionReport() {
  const [applied, setApplied] = useState<RetentionFilters | null>(null);
  const [load, setLoad] = useState<Load | null>(null);

  useEffect(() => {
    const readUrl = () => setApplied(retentionFiltersFromUrl(new URLSearchParams(location.search), new Date()));
    readUrl();
    window.addEventListener('popstate', readUrl);
    return () => window.removeEventListener('popstate', readUrl);
  }, []);

  useEffect(() => {
    if (!applied) return;
    const request = new AbortController();
    loadCalendarRetention(applied, request.signal).then(
      result => {
        if (!request.signal.aborted) setLoad({ filters: applied, ...result });
      },
      (error: unknown) => {
        if (!request.signal.aborted) setLoad({
          filters: applied, error: error instanceof Error ? error.message : 'Could not load retention.',
        });
      }
    );
    return () => request.abort();
  }, [applied]);

  function apply(filters: RetentionFilters) {
    const url = new URL(window.location.href);
    url.searchParams.delete('source');
    Object.entries(filters).forEach(([key, value]) => url.searchParams.set(key, value));
    if (url.href !== window.location.href) window.history.pushState(null, '', url);
    setApplied(filters);
  }

  const current = load?.filters === applied ? load : null;
  return { applied, apply, report: current?.report, historyUnavailable: current?.historyUnavailable, includesHistoricalCohorts: current?.includesHistoricalCohorts, error: current?.error, loading: !current };
}
