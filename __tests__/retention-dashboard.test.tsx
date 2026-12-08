import { fireEvent, render, screen, within } from '@testing-library/react';
import { RetentionDashboard } from '@/components/retention/RetentionDashboard';
import { useRetentionReport } from '@/components/retention/useRetentionReport';
import type { RetentionCohort, RetentionReport } from '@/lib/api/retention';

jest.mock('@/components/retention/useRetentionReport');

const mockedReport = jest.mocked(useRetentionReport);

function month(number: number) {
  const date = (offset: number) =>
    new Date(Date.UTC(2026, number + offset, 1)).toISOString().slice(0, 10);
  return { from: date(0), to: new Date(Date.parse(date(1)) - 86_400_000).toISOString().slice(0, 10) };
}

function cohort(number: number): RetentionCohort {
  const period = month(number);
  return {
    period,
    d7: null,
    d30: null,
    cells: Array.from({ length: 13 }, (_, offset) => ({
      firstOpenPeriod: period,
      activityPeriod: month(number + offset),
      offset,
      denominator: 4364,
      retained: offset === 0 ? 4364 : 2182,
      rate: offset === 0 ? null : 50,
      status: 'Observed',
    })),
  };
}

function renderReport(cohorts: RetentionCohort[], granularity: 'monthly' | 'weekly' = 'monthly', extra?: Partial<Pick<RetentionReport, 'source' | 'firebaseHistory' | 'breakdown' | 'headlines'>>, includesHistoricalCohorts = false) {
  const report: RetentionReport = {
    filters: {
      from: cohorts[0].period.from,
      to: cohorts[cohorts.length - 1].period.to,
      platform: 'all',
      country: 'Unknown',
      granularity,
    },
    timezone: 'UTC',
    snapshot: { refreshedAt: '2027-12-31T17:00:00Z', completeThrough: '2027-12-30', coverage: [] },
    headlines: [],
    cohorts,
    breakdown: [],
    ...extra,
  };
  const apply = jest.fn();
  mockedReport.mockReturnValue({ applied: report.filters, apply, report, historyUnavailable: undefined, includesHistoricalCohorts, error: undefined, loading: false });
  render(<RetentionDashboard />);
  return apply;
}

it('uses cumulative returns for the primary cards and keeps exact-day detail separate', () => {
  const day = (n: number) => ({ from: `2026-10-${String(n).padStart(2, '0')}`, to: `2026-10-${String(n).padStart(2, '0')}` });
  function metric(key: string, retained: number, start: number, end = start) {
    return {
      key, retained, denominator: 2, rate: retained * 50, status: 'Observed' as const, latest: day(1),
      cells: [{ ...cohort(9).cells[1], offset: end - 1, firstOpenPeriod: day(1), activityPeriod: { from: day(start).from, to: day(end).to },
        retained, denominator: 2, rate: retained * 50 }],
    };
  }
  const exact = [metric('D7', 0, 8), metric('D30', 0, 31)];
  renderReport([cohort(9)], 'weekly', {
    headlines: exact,
    breakdown: [...exact, metric('Within D7', 1, 2, 8), metric('Within D30', 1, 2, 31)],
  });

  for (const days of [7, 30]) {
    const heading = screen.getByRole('heading', { name: `Returned within ${days} days` });
    expect(heading.closest('article')).toHaveTextContent('1 of 2 returned');
    expect(heading.closest('article')).toHaveTextContent('50.0%');
  }
  const detail = within(screen.getByRole('region', { name: 'Daily returns' }));
  expect(detail.getByText('Returned on day 7 (D7)').parentElement).toHaveTextContent('0 of 2 returned');
  expect(detail.getByText('Returned on day 30 (D30)').parentElement).toHaveTextContent('0 of 2 returned');
});

it('shows twelve calendar columns and keeps cohorts in place when browsing follow-up periods', () => {
  const apply = renderReport(Array.from({ length: 12 }, (_, index) => cohort(index)));
  const table = within(within(screen.getByLabelText('Scrollable cohort table')).getByRole('table'));
  expect(table.getAllByRole('columnheader')).toHaveLength(13);
  expect(table.getByRole('columnheader', { name: /Dec 2026/i })).toBeVisible();
  expect(table.queryByRole('columnheader', { name: /Jan 2027/i })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Next activity periods' }));
  expect(table.getByRole('columnheader', { name: /Jan 2027/i })).toBeVisible();
  expect(table.getByRole('rowheader', { name: /Jan 2026/i })).toBeVisible();
  expect(table.getByLabelText(/M12.+First opens 2026-01-01.+2,182 of 4,364 returned/)).toBeVisible();
  expect(apply).not.toHaveBeenCalled();
});

it('pages older calendar-week cohorts and aligns the activity columns with their diagonal', () => {
  function week(index: number) {
    const day = (shift: number) =>
      new Date(Date.UTC(2026, 11, 21 + index * 7 + shift)).toISOString().slice(0, 10);
    return { from: day(0), to: day(6) };
  }
  const cohorts = Array.from({ length: 13 }, (_, index): RetentionCohort => {
    const period = week(index);
    return {
      period, d7: null, d30: null,
      cells: cohort(0).cells.map(cell => ({
        ...cell, firstOpenPeriod: period, activityPeriod: week(index + cell.offset),
      })),
    };
  });
  renderReport(cohorts, 'weekly');

  const table = within(screen.getByRole('table', { name: 'Cohort retention' }));
  expect(table.getByRole('columnheader', { name: /Dec 28.*Jan 3/ })).toBeVisible();
  expect(table.queryByRole('rowheader', { name: 'Dec 21–27' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next activity periods' }));
  fireEvent.click(screen.getByRole('button', { name: 'Previous cohorts' }));

  expect(table.getAllByRole('rowheader')).toHaveLength(1);
  expect(table.getByRole('columnheader', { name: 'Dec 21–27' })).toBeVisible();
  expect(table.getByLabelText(/W0.+4,364 new/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Previous activity periods' })).toBeDisabled();
});

it('renders a confirmed zero, a partial count and missing coverage as different states', () => {
  const first = cohort(0);
  const second = cohort(1);
  first.cells[1] = { ...first.cells[1], retained: 0, rate: 0 };
  first.cells[2] = { ...first.cells[2], status: 'Partial' };
  first.cells[3] = { ...first.cells[3], status: 'Unavailable', denominator: null, retained: null, rate: null };
  renderReport([first, second]);

  const table = within(screen.getByRole('table', { name: 'Cohort retention' }));
  expect(table.getByLabelText(/M1.+0 of 4,364 returned/)).toHaveTextContent('0%');
  expect(table.getByLabelText(/M2.+Partial.+2,182 of 4,364 returned/)).toHaveTextContent('2,182 *');
  expect(table.getByLabelText(/M3.+Unavailable/)).toHaveTextContent('Unavailable');
  expect(screen.getByText('* Partial period · Counts and rates use the dates with data.')).toBeVisible();

  const secondRow = table.getByRole('rowheader', { name: 'Feb 2026' }).closest('tr');
  expect(within(secondRow!).getAllByRole('cell')[0]).toBeEmptyDOMElement();
});

it('shows the calendar time zone on historical monthly cells only', () => {
  const historical = cohort(0);
  historical.cells[1] = { ...historical.cells[1], timeZone: 'UTC+03:00' };
  renderReport([historical, cohort(1)]);

  const table = within(screen.getByRole('table', { name: 'Cohort retention' }));
  expect(table.getByLabelText(/M1.+2026-01-01.+UTC\+03:00/)).toBeVisible();
  expect(table.getByLabelText(/^Returned in the next calendar month \(M1\) · First opens 2026-02-01/)).not.toHaveAccessibleName(/UTC\+03:00/);
  expect(screen.getByText('UTC+03:00 applies where shown in cell details.')).toBeVisible();
});


it('shows historical and current counts in one weekly table without source labels', () => {
  const archive = cohort(9);
  const current = cohort(10);
  archive.cells[0] = { ...archive.cells[0], denominator: 157, retained: 157 };
  current.cells[0] = { ...current.cells[0], denominator: 70, retained: 70 };
  current.cells[1] = { ...current.cells[1], denominator: 70, retained: 35, rate: 50, status: 'Partial' };
  renderReport([archive, current], 'weekly', { firebaseHistory: { from: archive.period.from, to: archive.period.to } }, true);
  const table = within(screen.getByRole('table', { name: 'Cohort retention' }));
  expect(table.getByLabelText(/157 new/)).toBeVisible();
  expect(table.getByLabelText(/70 new/)).toBeVisible();
  expect(table.queryByText(/Firebase|SirBro/)).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Weekly return rate' })).toBeVisible();
  expect(screen.getByLabelText(/W1.+35 of 70 returned.+Partial period/)).toBeVisible();
  expect(screen.queryByRole('button', { name: /Data coverage/ })).not.toBeInTheDocument();
  expect(screen.getByText('Daily return data is not available yet.')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Historical · Firebase' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Monthly' })).toBeVisible();
});


it('keeps the selections accessible when no exact-day cohort has a confirmed rate', () => {
  renderReport([cohort(9)], 'weekly', { breakdown: [{
    key: 'D1', retained: 0, denominator: 0, rate: null, status: 'Unavailable', latest: null,
    cells: [{ ...cohort(9).cells[0], status: 'Unavailable', retained: null, denominator: null, rate: null }],
  }] });

  const section = within(screen.getByRole('region', { name: 'Daily returns' }));
  expect(section.getByText('No confirmed rates for D1, D7 or D30.')).toBeVisible();
  expect(section.queryByRole('table')).not.toBeInTheDocument();
  fireEvent.click(section.getByRole('button', { name: 'By date' }));
  expect(within(section.getByRole('table')).getByText('Unavailable')).toBeVisible();
});

it('summarizes D1, D7 and D30 and prioritizes mature cohorts when expanding dates', () => {
  const dailyCell = (day: string, status: 'Observed' | 'Unavailable', returned: number, size: number) => ({
    ...cohort(9).cells[1], firstOpenPeriod: { from: day, to: day },
    status, retained: status === 'Observed' ? returned : null, denominator: status === 'Observed' ? size : null,
    rate: status === 'Observed' ? 100 * returned / size : null,
  });
  const d1 = [dailyCell('2026-10-26', 'Unavailable', 0, 0), dailyCell('2026-10-27', 'Observed', 5, 50), dailyCell('2026-10-28', 'Observed', 20, 100)];
  renderReport([cohort(9)], 'weekly', { breakdown: [
    { key: 'D1', retained: 25, denominator: 150, rate: 25 / 150 * 100, status: 'Observed', latest: null, cells: d1 },
    { key: 'D7', retained: 0, denominator: 50, rate: 0, status: 'Observed', latest: null, cells: [dailyCell('2026-10-23', 'Observed', 0, 50)] },
    { key: 'D30', retained: 0, denominator: 0, rate: null, status: 'Pending', latest: null, cells: [] },
    { key: 'M1', retained: 1, denominator: 1, rate: 100, status: 'Observed', latest: null, cells: [] },
  ] });

  const section = within(screen.getByRole('region', { name: 'Daily returns' }));
  expect(section.getByText('Returned on day 1 (D1)')).toBeVisible();
  expect(section.getByText('16.7%')).toBeVisible();
  expect(section.getByText('25 of 150 returned')).toBeVisible();
  expect(section.getByText('Returned on day 7 (D7)')).toBeVisible();
  expect(section.getByText('0%')).toBeVisible();
  expect(section.getByText('Returned on day 30 (D30)')).toBeVisible();
  expect(section.queryByText('100.0%')).not.toBeInTheDocument();
  expect(section.queryByRole('table')).not.toBeInTheDocument();

  fireEvent.click(section.getByRole('button', { name: 'By date' }));
  const dates = within(section.getByRole('table', { name: 'Returned on day 1 (D1) by date' }));
  const rows = dates.getAllByRole('row');
  expect(rows).toHaveLength(4);
  expect(within(rows[1]).getByText('2026-10-28')).toBeVisible();
  expect(within(rows[3]).getByText('2026-10-26')).toBeVisible();
  expect(within(rows[3]).getByText('Unavailable')).toBeVisible();
  fireEvent.mouseDown(section.getByRole('combobox', { name: 'Metric' }));
  fireEvent.click(screen.getByRole('option', { name: 'Returned on day 7 (D7)' }));
  expect(within(section.getByRole('table', { name: 'Returned on day 7 (D7) by date' })).getByText('2026-10-23')).toBeVisible();
});

it('shows exact-day and elapsed metrics with the selected cohort count and range', () => {
  const settled = {
    ...cohort(9).cells[1], firstOpenPeriod: { from: '2026-10-01', to: '2026-10-01' },
    retained: 18, denominator: 120, rate: 15,
  };
  function metric(key: string, from: string, to = from) {
    return {
      key, retained: 18, denominator: 120, rate: 15, status: 'Observed' as const, latest: null,
      cells: [{ ...settled, activityPeriod: { from, to } }],
    };
  }
  renderReport([cohort(9)], 'weekly', { breakdown: [
    metric('D14', '2026-10-15'),
    metric('Within D30', '2026-10-02', '2026-10-31'),
    metric('Elapsed W12', '2026-12-18', '2026-12-24'),
  ] });

  const section = within(screen.getByRole('region', { name: 'Daily returns' }));
  fireEvent.click(section.getByRole('button', { name: 'By date' }));
  for (const [label, period] of [
    ['Returned on day 14 (D14)', '2026-10-15'],
    ['Returned within 30 days', '2026-10-02 to 2026-10-31'],
    ['D78–D84', '2026-12-18 to 2026-12-24'],
  ]) {
    fireEvent.mouseDown(section.getByRole('combobox', { name: 'Metric' }));
    fireEvent.click(screen.getByRole('option', { name: label }));
    const table = within(section.getByRole('table', { name: `${label} by date` }));
    expect(table.getByText(period)).toBeVisible();
    expect(table.getByText('18 of 120 (15.0%)')).toBeVisible();
  }
});
