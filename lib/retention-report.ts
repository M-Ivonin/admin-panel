import { getRetentionReport, type Period, type RetentionCell, type RetentionCohort, type RetentionFilters, type RetentionReport } from '@/lib/api/retention';

const dayMs = 86_400_000;

export function retentionFilterError(filters: RetentionFilters, today: string): string | null {
  if (!filters.from || !filters.to || filters.from > filters.to || filters.to > today) {
    return 'Choose a valid first-open date range ending today or earlier.';
  }
  if (Date.parse(filters.to) - Date.parse(filters.from) > 730 * dayMs) {
    return 'Choose a range of up to 731 days.';
  }
  return null;
}

export function retentionFiltersFromUrl(params: URLSearchParams, now: Date): RetentionFilters {
  const to = now.toISOString().slice(0, 10);
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1)).toISOString().slice(0, 10);
  const date = (key: string) => {
    const value = params.get(key);
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
      && new Date(value).toISOString().slice(0, 10) === value ? value : null;
  };
  const platform = params.get('platform');
  const country = params.get('country') ?? 'all';
  const filters: RetentionFilters = {
    from: date('from') ?? from,
    to: date('to') ?? to,
    platform: platform === 'ios' || platform === 'android' ? platform : 'all',
    country: /^(all|Unknown|[A-Z]{2})$/.test(country) ? country : 'all',
    granularity: params.get('granularity') === 'monthly' && params.get('source') !== 'firebase' ? 'monthly' : 'weekly',
  };
  return retentionFilterError(filters, to) ? { ...filters, from, to } : filters;
}

function needsHistoricalCohort(cohort: RetentionCohort) {
  const status = cohort.cells[0]?.status;
  return status !== 'Observed' && status !== 'Partial' && status !== 'No cohort';
}

export async function loadCalendarRetention(filters: RetentionFilters, signal: AbortSignal): Promise<{
  report: RetentionReport;
  historyUnavailable?: boolean;
  includesHistoricalCohorts?: boolean;
}> {
  const report = await getRetentionReport(filters, signal);
  const history = report.firebaseHistory;
  if (filters.granularity !== 'weekly' || !history || !report.cohorts.some(row =>
    row.period.from <= history.to && row.period.to >= history.from && needsHistoricalCohort(row))) {
    return { report };
  }

  try {
    const archived = await getRetentionReport({ ...filters, source: 'firebase' }, signal);
    const archiveByWeek = new Map(archived.cohorts.map(row => [row.period.from, row]));
    const cohorts = report.cohorts.map(row => {
      if (!needsHistoricalCohort(row)) return row;
      const fallback = archiveByWeek.get(row.period.from);
      const archivedStatus = fallback?.cells[0]?.status;
      // Keep the full acquisition population and its follow-ups together.
      return fallback && (archivedStatus === 'Observed' || archivedStatus === 'No cohort') ? fallback : row;
    });
    const includesHistoricalCohorts = cohorts.some((cohort, index) => cohort !== report.cohorts[index]);
    return includesHistoricalCohorts ? { report: { ...report, cohorts }, includesHistoricalCohorts } : { report };
  } catch (error) {
    if (signal.aborted) throw error;
    return { report, historyUnavailable: true };
  }
}

export const periodText = ({ from, to }: Period) => from === to ? from : `${from} to ${to}`;
export const rateText = (rate: number) => `${rate === 0 ? '0' : rate.toFixed(1)}%`;
export const numberText = (value: number) => value.toLocaleString('en-US');

export function cellDescription(cell: RetentionCell, unit: 'M' | 'W' | 'Offset') {
  const count = cell.denominator === null ? '' : cell.offset === 0
    ? ` · ${numberText(cell.denominator)} new`
    : ` · ${numberText(cell.retained ?? 0)} of ${numberText(cell.denominator)} returned`;
  return `${unit}${cell.offset} · First opens ${periodText(cell.firstOpenPeriod)} · Activity ${periodText(cell.activityPeriod)} · ${cell.status}${count}`;
}

export function retentionCsv({ filters, cohorts }: RetentionReport): string {
  const rows = cohorts.flatMap(({ cells }) => cells.map(cell => [
    filters.granularity, cell.firstOpenPeriod.from, cell.firstOpenPeriod.to,
    cell.activityPeriod.from, cell.activityPeriod.to, cell.offset,
    cell.retained, cell.denominator, cell.rate?.toFixed(6), cell.status,
  ].map(value => value ?? '').join(',')));
  return [
    'granularity,first_open_from,first_open_to,activity_from,activity_to,period_offset,retained_count,denominator,rate_percent,status',
    ...rows,
  ].join('\r\n') + '\r\n';
}
