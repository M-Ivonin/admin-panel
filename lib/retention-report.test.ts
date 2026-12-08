import { getRetentionReport, type RetentionCell, type RetentionCohort, type RetentionReport } from './api/retention';
import { adminAuthFetch } from '@/modules/http/admin-auth-client';

jest.mock('@/modules/http/admin-auth-client');
import { loadCalendarRetention, retentionCalendarTime, retentionCsv, retentionFiltersFromUrl } from './retention-report';

afterEach(() => jest.mocked(adminAuthFetch).mockReset());

const emptyPeriod = { from: '2026-10-01', to: '2026-10-31' };
const activity = { from: '2026-11-01', to: '2026-11-30' };

it('exposes the same diagonal, observed zero and unknown data in the CSV', () => {
  const report: RetentionReport = {
    timezone: 'UTC',
    filters: { from: emptyPeriod.from, to: emptyPeriod.to, granularity: 'monthly', country: 'Unknown', platform: 'all' },
    snapshot: { refreshedAt: null, completeThrough: null, coverage: [] },
    headlines: [],
    breakdown: [],
    cohorts: [{ period: emptyPeriod, d7: null, d30: null, cells: [
      { firstOpenPeriod: emptyPeriod, activityPeriod: emptyPeriod, offset: 0, denominator: 10, retained: 10, rate: null, status: 'Observed' },
      { firstOpenPeriod: emptyPeriod, activityPeriod: activity, offset: 1, denominator: 10, retained: 0, rate: 0, status: 'Observed' },
      { firstOpenPeriod: emptyPeriod, activityPeriod: { from: '2026-12-01', to: '2026-12-31' }, offset: 2, denominator: null, retained: null, rate: null, status: 'Unavailable' },
    ] }],
  };
  const csv = retentionCsv(report);
  expect(csv.split('\r\n').slice(1, 4).map(line => line.split(',').slice(0, 10).join(','))).toEqual([
    'monthly,2026-10-01,2026-10-31,2026-10-01,2026-10-31,0,10,10,,Observed',
    'monthly,2026-10-01,2026-10-31,2026-11-01,2026-11-30,1,0,10,0.000000,Observed',
    'monthly,2026-10-01,2026-10-31,2026-12-01,2026-12-31,2,,,,Unavailable',
  ]);
  expect(csv).toContain('calendar,M1,Returned in the next calendar month (M1),');
});

it('exports the cumulative card and distinct exact-day and elapsed rows with their definitions', () => {
  const report = reportWith([calendarRow(archiveWeek, liveWeek, 2, 1)], 'sirbro');
  const daily = { from: '2026-10-26', to: '2026-10-26' };
  function metric(key: string, retained: number, from: string, to: string) {
    const cell = { ...report.cohorts[0].cells[1], firstOpenPeriod: daily, activityPeriod: { from, to },
      offset: 7, retained, rate: retained * 50 };
    return { key, retained, denominator: 2, rate: retained * 50, status: 'Observed' as const, latest: daily, cells: [cell] };
  }
  report.breakdown = [
    metric('D7', 0, '2026-11-02', '2026-11-02'),
    metric('Within D7', 1, '2026-10-27', '2026-11-02'),
    metric('Elapsed W1', 1, '2026-10-27', '2026-11-02'),
  ];
  report.headlines = [report.breakdown[0]];
  report.breakdown[1].cells.push({ ...report.breakdown[1].cells[0], status: 'Partial' });

  const csv = retentionCsv(report);
  expect(csv).toContain('calendar,W1,Returned in the next calendar week (W1),');
  expect(csv).toContain('0,2,0.000000,Observed,by_date,D7,Returned on day 7 (D7),');
  expect(csv).toContain('1,2,50.000000,Observed,by_date,Within D7,Returned within 7 days,');
  expect(csv).toContain('1,2,50.000000,Observed,by_date,Elapsed W1,D1–D7,');
  expect(csv).toContain('1,2,50.000000,Observed,headline,Within D7,Returned within 7 days,');
  expect(csv).toContain('Unique cohort users who opened on D7 ÷ fully observed cohort size × 100');
  expect(csv).toContain('Unique cohort users who opened at least once in D1–D7 ÷ fully observed cohort size × 100');
  expect(csv).toContain('7,,,,Partial,by_date,Within D7,');
  expect(csv).not.toContain('headline,D7,');
});

it('uses the Firebase calendar at midnight while retaining applied URL filters and grouping', () => {
  const now = new Date('2026-11-30T21:00:00Z');
  expect(retentionFiltersFromUrl(new URLSearchParams('platform=ios&country=Unknown&granularity=weekly'), now)).toEqual({
    from: '2026-01-01', to: '2026-12-01', platform: 'ios', country: 'Unknown', granularity: 'weekly',
  });
});

it('formats a snapshot instant in its report calendar across midnight', () => {
  const refresh = new Date('2026-12-06T21:30:00Z');
  expect(retentionCalendarTime(refresh, 'UTC+03:00').slice(0, 16)).toBe('2026-12-07T00:30');
  expect(retentionCalendarTime(refresh, 'UTC').slice(0, 16)).toBe('2026-12-06T21:30');
});

it('opens the combined weekly view from a historical link and keeps an explicit Monthly view', () => {
  const now = new Date('2026-12-07T00:00Z');
  expect(retentionFiltersFromUrl(new URLSearchParams('source=firebase&granularity=monthly'), now))
    .toMatchObject({ granularity: 'weekly' });
  expect(retentionFiltersFromUrl(new URLSearchParams('source=firebase'), now)).not.toHaveProperty('source');
  expect(retentionFiltersFromUrl(new URLSearchParams('granularity=monthly'), now)).toMatchObject({ granularity: 'monthly' });
});

it('omits an unset source and never labels an older server’s SirBro report as Firebase', async () => {
  const fetch = jest.mocked(adminAuthFetch);
  fetch.mockResolvedValue({ ok: true, json: async () => ({ cohorts: [] }) } as Response);
  const filters = retentionFiltersFromUrl(new URLSearchParams(), new Date('2026-12-07T00:00Z'));
  const signal = new AbortController().signal;
  await expect(getRetentionReport({ ...filters, source: undefined }, signal)).resolves.toEqual({ cohorts: [] });
  expect(fetch.mock.calls.at(-1)?.[0].path).not.toContain('source=');
  await expect(getRetentionReport({ ...filters, source: 'firebase' }, signal)).rejects.toThrow('Firebase history is unavailable.');
});

const archiveWeek = { from: '2026-10-26', to: '2026-11-01' };
const liveWeek = { from: '2026-11-02', to: '2026-11-08' };
const nextWeek = { from: '2026-11-09', to: '2026-11-15' };
const weeklyFilters = { from: archiveWeek.from, to: liveWeek.to, platform: 'ios', country: 'UA', granularity: 'weekly' } as const;
const signal = new AbortController().signal;

function calendarRow(period: typeof archiveWeek, next: typeof archiveWeek, size: number | null, returns: number | null): RetentionCohort {
  return { period, d7: null, d30: null, cells: [
    { firstOpenPeriod: period, activityPeriod: period, offset: 0,
      denominator: size, retained: size, rate: null, status: size === null ? 'Unavailable' : 'Observed' },
    { firstOpenPeriod: period, activityPeriod: next, offset: 1, denominator: returns === null ? null : size,
      retained: returns, rate: size && returns !== null ? returns / size * 100 : null,
      status: returns === null ? 'Unavailable' : 'Observed' },
  ] };
}

function reportWith(cohorts: RetentionCohort[], source: 'sirbro' | 'firebase'): RetentionReport {
  return { filters: weeklyFilters, timezone: 'UTC', source, firebaseHistory: { from: archiveWeek.from, to: liveWeek.to },
    snapshot: { refreshedAt: null, completeThrough: null, coverage: [] }, cohorts, headlines: [], breakdown: [] };
}

it('fills an unavailable week with a whole historical cohort and prefers a tracked cohort on overlapping dates', async () => {
  const tracked = calendarRow(liveWeek, nextWeek, 73, null);
  const primary = reportWith([calendarRow(archiveWeek, liveWeek, null, null), tracked], 'sirbro');
  const old = calendarRow(archiveWeek, liveWeek, 157, 7);
  const historical = reportWith([old, calendarRow(liveWeek, nextWeek, 201, 21)], 'firebase');
  const fetch = jest.mocked(adminAuthFetch);
  fetch.mockClear().mockResolvedValueOnce({ ok: true, json: async () => primary } as Response)
    .mockResolvedValueOnce({ ok: true, json: async () => historical } as Response);
  const { report, includesHistoricalCohorts } = await loadCalendarRetention(weeklyFilters, signal);
  expect(includesHistoricalCohorts).toBe(true);
  expect(report.cohorts).toEqual([old, tracked]);
  expect(report.cohorts[1].cells[1].rate).toBeNull();
  const queries = fetch.mock.calls.map(([request]) => new URL(request.path, 'https://example.test').searchParams);
  expect(queries.map(params => [params.get('from'), params.get('platform'), params.get('country'), params.get('source')]))
    .toEqual([[archiveWeek.from, 'ios', 'UA', null], [archiveWeek.from, 'ios', 'UA', 'firebase']]);
  const csv = retentionCsv(report);
  expect(csv).toContain('7,157,4.458599,Observed');
  expect(csv).not.toMatch(/firebase|sirbro|source/i);
});

it('preserves the main report if history fails and skips the history request for Monthly', async () => {
  const primary = reportWith([calendarRow(archiveWeek, liveWeek, null, null)], 'sirbro');
  const response = { ok: true, json: async () => primary } as Response;
  const fetch = jest.mocked(adminAuthFetch);
  fetch.mockClear().mockResolvedValueOnce(response).mockResolvedValueOnce({ ok: false, status: 503 } as Response);
  await expect(loadCalendarRetention(weeklyFilters, signal)).resolves.toEqual({ report: primary, historyUnavailable: true });
  fetch.mockClear().mockResolvedValueOnce(response);
  await expect(loadCalendarRetention({ ...weeklyFilters, granularity: 'monthly' }, signal)).resolves.toEqual({ report: primary });
  expect(fetch).toHaveBeenCalledTimes(1);
});


it('avoids a history request if the tracked cohorts already cover the selected archive dates', async () => {
  const primary = reportWith([calendarRow(archiveWeek, liveWeek, 157, 0)], 'sirbro');
  const fetch = jest.mocked(adminAuthFetch);
  fetch.mockClear().mockResolvedValueOnce({ ok: true, json: async () => primary } as Response);
  await expect(loadCalendarRetention(weeklyFilters, signal)).resolves.toEqual({ report: primary });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('fills Monthly with a whole historical cohort and keeps its chart points and CSV counts', async () => {
  const filters = { ...weeklyFilters, granularity: 'monthly' as const };
  const primary = reportWith([calendarRow(archiveWeek, liveWeek, null, null)], 'sirbro');
  primary.filters = filters;
  primary.firebaseHistory = { from: archiveWeek.from, to: liveWeek.to, monthly: true };
  const archiveRow = calendarRow(archiveWeek, liveWeek, 157, 9);
  archiveRow.cells[0].status = 'Partial';
  archiveRow.cells[1].status = 'Partial';
  archiveRow.d7 = { ...archiveRow.cells[1], offset: 7 };
  const tracked = calendarRow(liveWeek, nextWeek, 73, null);
  primary.cohorts.push(tracked);
  const historical = reportWith([archiveRow, calendarRow(liveWeek, nextWeek, 201, 20)], 'firebase');
  historical.filters = filters;
  const fetch = jest.mocked(adminAuthFetch);
  fetch.mockClear().mockResolvedValueOnce({ ok: true, json: async () => primary } as Response)
    .mockResolvedValueOnce({ ok: true, json: async () => historical } as Response);

  try {
    const { report, includesHistoricalCohorts } = await loadCalendarRetention(filters, signal);
    expect(includesHistoricalCohorts).toBe(true);
    expect(report.cohorts).toEqual([archiveRow, tracked]);
    expect(retentionCsv(report)).toContain('9,157,5.732484,Partial');
    expect(fetch.mock.calls.at(-1)?.[0].path).toContain('granularity=monthly');
  } finally {
    fetch.mockReset();
  }
});

it('shows the confirmed part of a recent week from the archive as one cohort', async () => {
  const primary = reportWith([calendarRow(liveWeek, nextWeek, null, null)], 'sirbro');
  primary.cohorts[0].cells[0].status = 'Pending';
  const available = calendarRow(liveWeek, nextWeek, 40, null);
  available.cells[0].status = 'Partial';
  available.cells[1].status = 'Pending';
  const archive = reportWith([available], 'firebase');
  jest.mocked(adminAuthFetch).mockClear()
    .mockResolvedValueOnce({ ok: true, json: async () => primary } as Response)
    .mockResolvedValueOnce({ ok: true, json: async () => archive } as Response);

  const result = await loadCalendarRetention(weeklyFilters, signal);

  expect(result.includesHistoricalCohorts).toBe(true);
  expect(result.report.cohorts).toEqual([available]);
  expect(retentionCsv(result.report)).toContain('0,40,40,,Partial');
});

it.each([false, true])('keeps a supported native partial cohort and fills a coverage gap as a whole (covered=%s)', async covered => {
  const native = calendarRow(liveWeek, nextWeek, 1, 1);
  native.cells[0].status = 'Partial';
  if (covered) native.cells[0].acquisitionCovered = true;
  const available = calendarRow(liveWeek, nextWeek, 78, 4);
  available.cells[0].status = 'Partial';
  const primary = reportWith([native], 'sirbro');
  const archive = reportWith([available], 'firebase');
  const fetch = jest.mocked(adminAuthFetch)
    .mockResolvedValueOnce({ ok: true, json: async () => primary } as Response)
    .mockResolvedValueOnce({ ok: true, json: async () => archive } as Response);
  const result = await loadCalendarRetention(weeklyFilters, signal);
  expect(result.report.cohorts).toEqual([covered ? native : available]);
  expect(fetch).toHaveBeenCalledTimes(covered ? 1 : 2);
});

it('retains a verified native cohort with no first opens yet', async () => {
  const native = calendarRow(liveWeek, nextWeek, null, null);
  native.cells[0] = { ...native.cells[0], acquisitionCovered: true, status: 'Pending' };
  const primary = reportWith([native], 'sirbro');
  const fetch = jest.mocked(adminAuthFetch)
    .mockResolvedValueOnce({ ok: true, json: async () => primary } as Response);
  const result = await loadCalendarRetention(weeklyFilters, signal);
  expect(result.report.cohorts).toEqual([native]);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it.each(['weekly', 'monthly'] as const)('refreshes monthly headlines in %s view even if the calendar and Daily returns do not need the archive', async granularity => {
  const filters = { ...weeklyFilters, from: '2026-05-01', to: '2026-12-07', granularity };
  const periods = Array.from({ length: 8 }, (_, i) => ({
    from: new Date(Date.UTC(2026, 4 + i, 1)).toISOString().slice(0, 10),
    to: new Date(Date.UTC(2026, 5 + i, 0)).toISOString().slice(0, 10),
  }));
  const month = (i: number, denominator: number | null, retained: number | null, status?: RetentionCell['status']): RetentionCell => {
    const cell = calendarRow(periods[i], periods[i + 1], denominator, retained).cells[1];
    return status ? { ...cell, status } : cell;
  };
  const native = [
    month(0, null, null),
    month(1, null, null, 'Pending'),
    month(2, 50, 10),
    { ...month(3, null, null), acquisitionCovered: true as const },
    month(4, 15, 3, 'Partial'),
    month(5, 0, 0, 'No cohort'),
    month(6, null, null, 'Pending'),
  ];
  const archived = [
    month(0, 100, 40),
    month(1, 10, 0),
    month(2, 120, 2),
    month(3, 140, 3),
    month(4, 160, 4),
    month(5, 180, 5),
    month(6, 200, 7, 'Partial'),
  ];
  const primary = reportWith([], 'sirbro');
  primary.filters = filters;
  primary.firebaseHistory = { from: '2026-05-01', to: '2026-12-06', monthly: true };
  primary.headlines = [{ key: 'M1', retained: 10, denominator: 50, rate: 20, latest: periods[2], status: 'Observed' }];
  primary.breakdown = [{ ...primary.headlines[0], cells: native }];
  const archive = reportWith([], 'firebase');
  archive.filters = filters;
  archive.breakdown = [{ key: 'M1', cells: archived, retained: 0, denominator: 0, rate: null, latest: null, status: 'Unavailable' }];
  const fetch = jest.mocked(adminAuthFetch);
  fetch.mockClear()
    .mockResolvedValueOnce({ ok: true, json: async () => primary } as Response)
    .mockResolvedValueOnce({ ok: true, json: async () => archive } as Response);

  const result = await loadCalendarRetention(filters, signal);

  expect(fetch).toHaveBeenCalledTimes(2);
  expect(result.report.headlines[0]).toEqual({ ...primary.headlines[0], retained: 50, denominator: 160, rate: 31.25 });
  expect(result.report.breakdown[0].cells).toEqual([...archived.slice(0, 2), ...native.slice(2)]);
});

it('backfills confirmed exact-day cohorts in Monthly, preserves tracked zero and weights the chosen daily cohorts', async () => {
  const make = (key: string, cells: RetentionCohort['cells']) => ({ key, cells, denominator: 0, retained: 0, rate: null, latest: null, status: 'Unavailable' as const });
  const missing = calendarRow(archiveWeek, liveWeek, null, null).cells[1];
  const tracked = { ...calendarRow(liveWeek, nextWeek, 20, 0).cells[1], acquisitionCovered: true as const };
  const trackedWithMissingReturns = { ...calendarRow(liveWeek, nextWeek, null, null).cells[1], acquisitionCovered: true as const };
  const archived = [calendarRow(archiveWeek, liveWeek, 10, 3).cells[1], calendarRow(liveWeek, nextWeek, 200, 40).cells[1]];
  const primary = reportWith([], 'sirbro');
  primary.firebaseHistory = { from: archiveWeek.from, to: liveWeek.to, daily: true, relative: true };
  primary.breakdown = [
    make('D1', [missing, tracked]), make('D7', [missing, trackedWithMissingReturns]),
    make('D14', [missing, tracked]), make('Within D30', [missing, trackedWithMissingReturns]),
    make('Elapsed W2', [missing, tracked]),
  ];
  const history = reportWith([], 'firebase');
  history.breakdown = primary.breakdown.map(({ key }) => make(key, archived));
  const fetch = jest.mocked(adminAuthFetch);
  fetch.mockClear().mockResolvedValueOnce({ ok: true, json: async () => primary } as Response)
    .mockResolvedValueOnce({ ok: true, json: async () => history } as Response);
  const { report, includesHistoricalCohorts } = await loadCalendarRetention({ ...weeklyFilters, granularity: 'monthly' }, signal);
  expect(includesHistoricalCohorts).toBe(false);
  expect(report.breakdown[0]).toMatchObject({ retained: 3, denominator: 30, rate: 10, status: 'Observed' });
  expect(report.breakdown[0].cells[1].rate).toBe(0);
  expect(report.breakdown[1]).toMatchObject({ retained: 3, denominator: 10, rate: 30 });
  expect(report.breakdown[1].cells[1]).toEqual(trackedWithMissingReturns);
  expect(report.breakdown.filter(({ key }) => ['D14', 'Within D30', 'Elapsed W2'].includes(key))).toMatchObject([
    { key: 'D14', retained: 3, denominator: 30, rate: 10 },
    { key: 'Within D30', cells: [archived[0], trackedWithMissingReturns], retained: 3, denominator: 10, rate: 30 },
    { key: 'Elapsed W2', retained: 3, denominator: 30, rate: 10 },
  ]);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('shows a covered Firebase date without acquisitions as No cohort in the breakdown and headline', async () => {
  const unavailable = {
    ...calendarRow(archiveWeek, liveWeek, null, null).cells[1], offset: 7,
    firstOpenPeriod: { from: '2026-10-26', to: '2026-10-26' },
    activityPeriod: { from: '2026-11-02', to: '2026-11-02' },
  };
  const empty = { ...unavailable, status: 'No cohort' as const, denominator: 0 };
  const primary = reportWith([], 'sirbro');
  primary.firebaseHistory = { from: archiveWeek.from, to: liveWeek.to, relative: true };
  const metric = { key: 'D7', denominator: 0, retained: 0, rate: null, latest: null, status: 'Unavailable' as const };
  primary.headlines = [metric];
  primary.breakdown = [{ ...metric, cells: [unavailable] }];
  const archive = reportWith([], 'firebase');
  archive.breakdown = [{ ...metric, cells: [empty], status: 'No cohort' }];
  jest.mocked(adminAuthFetch)
    .mockResolvedValueOnce({ ok: true, json: async () => primary } as Response)
    .mockResolvedValueOnce({ ok: true, json: async () => archive } as Response);

  const { report } = await loadCalendarRetention(weeklyFilters, signal);
  expect(report.breakdown[0]).toMatchObject({ cells: [empty], status: 'No cohort', denominator: 0, rate: null });
  expect(report.headlines[0]).toMatchObject({ status: 'No cohort', denominator: 0, rate: null });
});
