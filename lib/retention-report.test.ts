import { getRetentionReport, type RetentionReport } from './api/retention';
import { adminAuthFetch } from '@/modules/http/admin-auth-client';

jest.mock('@/modules/http/admin-auth-client');
import { retentionCsv, retentionFiltersFromUrl } from './retention-report';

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
  expect(retentionCsv(report).split('\r\n').slice(1, 4)).toEqual([
    'monthly,2026-10-01,2026-10-31,2026-10-01,2026-10-31,0,10,10,,Observed,sirbro',
    'monthly,2026-10-01,2026-10-31,2026-11-01,2026-11-30,1,0,10,0.000000,Observed,sirbro',
    'monthly,2026-10-01,2026-10-31,2026-12-01,2026-12-31,2,,,,Unavailable,sirbro',
  ]);
});

it('uses UTC month defaults while retaining applied URL filters and grouping', () => {
  const now = new Date('2026-12-07T00:00:00Z');
  expect(retentionFiltersFromUrl(new URLSearchParams('platform=ios&country=Unknown&granularity=weekly'), now)).toEqual({
    from: '2026-01-01', to: '2026-12-07', platform: 'ios', country: 'Unknown', granularity: 'weekly',
  });
});

it('keeps the Firebase source when reloading a historical deep link', () => {
  expect(retentionFiltersFromUrl(new URLSearchParams('source=firebase&granularity=monthly'), new Date('2026-12-07T00:00Z')))
    .toMatchObject({ source: 'firebase', granularity: 'weekly' });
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
