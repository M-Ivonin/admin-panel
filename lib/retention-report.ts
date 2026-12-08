import { getRetentionReport, type Period, type RetentionCell, type RetentionFilters, type RetentionReport } from '@/lib/api/retention';

const dayMs = 86_400_000;
export const RETENTION_TIME_ZONE = 'UTC+03:00';

export function retentionCalendarTime(now: Date, timezone: RetentionReport['timezone'] = RETENTION_TIME_ZONE): string {
  const offset = timezone === RETENTION_TIME_ZONE ? 3 * 60 * 60 * 1000 : 0;
  return new Date(now.getTime() + offset).toISOString();
}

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
  const to = retentionCalendarTime(now).slice(0, 10);
  const day = new Date(to);
  const from = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() - 11, 1)).toISOString().slice(0, 10);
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

function needsHistoricalData(cell?: RetentionCell) {
  return cell?.status === 'Unavailable' || cell?.status === 'Pending';
}

function needsHistoricalCohort(cell?: RetentionCell) {
  return !cell?.acquisitionCovered && (needsHistoricalData(cell) || cell?.status === 'Partial');
}

function intersects(a: Period, b: Period) {
  return a.from <= b.to && a.to >= b.from;
}

function needsHistoricalMetricData(cell: RetentionCell) {
  return !cell.acquisitionCovered && needsHistoricalData(cell);
}

function mergeHistoricalMetrics(current: RetentionReport['breakdown'], historical: RetentionReport['breakdown'], metricKeys: ReadonlySet<string>) {
  const historyByKey = new Map(historical.map(metric => [metric.key, metric]));
  return current.map(metric => {
    const history = historyByKey.get(metric.key);
    if (!metricKeys.has(metric.key) || !history) return metric;
    const historyByPeriod = new Map(history.cells.map(cell => [cell.firstOpenPeriod.from, cell]));
    const cells = metric.cells.map(cell => {
      if (!needsHistoricalMetricData(cell)) return cell;
      const archived = historyByPeriod.get(cell.firstOpenPeriod.from);
      const confirmed = archived?.status === 'Observed' || archived?.status === 'No cohort';
      return confirmed && archived.firstOpenPeriod.to === cell.firstOpenPeriod.to ? archived : cell;
    });
    if (cells.every((cell, i) => cell === metric.cells[i])) return metric;
    let retained = 0;
    let denominator = 0;
    let latest = null;
    for (const cell of cells) {
      if (cell.status !== 'Observed') continue;
      retained += cell.retained ?? 0;
      denominator += cell.denominator ?? 0;
      latest = cell.firstOpenPeriod;
    }
    const incomplete = ['Unavailable', 'Partial', 'Pending'] as const;
    const status: RetentionCell['status'] = denominator > 0
      ? 'Observed'
      : incomplete.find(candidate => cells.some(cell => cell.status === candidate)) ?? 'No cohort';
    const rate = denominator > 0 ? retained / denominator * 100 : null;
    return { ...metric, cells, retained, denominator, latest, rate, status };
  });
}

export async function loadCalendarRetention(filters: RetentionFilters, signal: AbortSignal): Promise<{
  report: RetentionReport;
  historyUnavailable?: boolean;
  includesHistoricalCohorts?: boolean;
}> {
  const report = await getRetentionReport(filters, signal);
  const history = report.firebaseHistory;
  if (!history) return { report };
  const fillCalendar = (filters.granularity === 'weekly' || history.monthly) && report.cohorts.some(row =>
    intersects(row.period, history) && needsHistoricalCohort(row.cells[0]));
  const historicalMetricKeys = new Set([
    ...(history.relative ? report.breakdown.filter(({ key }) => !key.startsWith('M')).map(({ key }) => key)
      : history.daily ? ['D1', 'D7', 'D30'] : []),
    ...(history.monthly ? ['M1', 'M2', 'M3', 'M6', 'M12'] : []),
  ]);
  const fillMetrics = report.breakdown.some(metric => historicalMetricKeys.has(metric.key) &&
    metric.cells.some(cell => intersects(cell.firstOpenPeriod, history) && needsHistoricalMetricData(cell)));
  if (!fillCalendar && !fillMetrics) return { report };

  try {
    const archived = await getRetentionReport({ ...filters, source: 'firebase' }, signal);
    const archiveByPeriod = new Map(archived.cohorts.map(row => [row.period.from, row]));
    const cohorts = fillCalendar && archived.filters.granularity === filters.granularity ? report.cohorts.map(row => {
      if (!needsHistoricalCohort(row.cells[0])) return row;
      const fallback = archiveByPeriod.get(row.period.from);
      const archivedStatus = fallback?.cells[0]?.status;
      // Keep the full acquisition population and its follow-ups together.
      return fallback && (archivedStatus === 'Observed' || archivedStatus === 'No cohort' || archivedStatus === 'Partial') ? fallback : row;
    }) : report.cohorts;
    const breakdown = fillMetrics ? mergeHistoricalMetrics(report.breakdown, archived.breakdown, historicalMetricKeys) : report.breakdown;
    const includesHistoricalCohorts = cohorts.some((row, index) => row !== report.cohorts[index]);
    if (!includesHistoricalCohorts && breakdown.every((metric, index) => metric === report.breakdown[index])) return { report };
    const headlines = report.headlines.map(metric => {
      const calculated = breakdown.find(item => item.key === metric.key);
      if (!calculated) return metric;
      const { retained, denominator, rate, latest, status } = calculated;
      return { ...metric, retained, denominator, rate, latest, status };
    });
    return { report: { ...report, timezone: archived.timezone, cohorts, breakdown, headlines }, includesHistoricalCohorts };
  } catch (error) {
    if (signal.aborted) throw error;
    return { report, historyUnavailable: true };
  }
}

export const periodText = ({ from, to }: Period) => from === to ? from : `${from} to ${to}`;
export const rateText = (rate: number) => `${rate === 0 ? '0' : rate.toFixed(1)}%`;
export const numberText = (value: number) => value.toLocaleString('en-US');

export function cellDescription(cell: RetentionCell, unit: 'M' | 'W') {
  const count = cell.denominator === null ? '' : cell.offset === 0
    ? ` · ${numberText(cell.denominator)} new`
    : ` · ${numberText(cell.retained ?? 0)} of ${numberText(cell.denominator)} returned`;
  const timeZone = cell.timeZone ? ` (${cell.timeZone})` : '';
  return `${unit}${cell.offset} · First opens ${periodText(cell.firstOpenPeriod)} · Activity ${periodText(cell.activityPeriod)}${timeZone} · ${cell.status}${count}`;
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
