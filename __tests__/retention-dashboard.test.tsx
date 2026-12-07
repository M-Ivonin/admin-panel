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

function renderReport(cohorts: RetentionCohort[], granularity: 'monthly' | 'weekly' = 'monthly', extra?: Pick<RetentionReport, 'source' | 'firebaseHistory'>) {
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
  mockedReport.mockReturnValue({ applied: report.filters, apply, report, error: undefined, loading: false });
  render(<RetentionDashboard />);
  return apply;
}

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
  expect(screen.getByText('* Partial period')).toBeVisible();

  const secondRow = table.getByRole('rowheader', { name: 'Feb 2026' }).closest('tr');
  expect(within(secondRow!).getAllByRole('cell')[0]).toBeEmptyDOMElement();
});


it('opens Firebase history with the archive range and labels its weekly sessions separately', () => {
  const firebaseHistory = { from: '2026-10-26', to: '2026-11-29' };
  const apply = renderReport([cohort(0)], 'monthly', { firebaseHistory });
  fireEvent.click(screen.getByRole('button', { name: 'Historical · Firebase' }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ ...firebaseHistory, source: 'firebase', granularity: 'weekly' }));
});

it('shows the historical source and W1/W2 chart in Firebase mode', () => {
  renderReport([cohort(0)], 'weekly', { source: 'firebase' });
  expect(screen.getByRole('heading', { name: 'Cohort retention · Firebase' })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Weekly session return rate' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Monthly' })).not.toBeInTheDocument();
});


it('keeps the selected acquisition dates when they overlap the Firebase archive', () => {
  const originalSearch = window.location.search;
  window.location.search = '?from=2026-10-01&to=2026-10-31';
  try {
    const apply = renderReport([cohort(9)], 'monthly', { firebaseHistory: { from: '2026-10-26', to: '2026-11-29' } });
    fireEvent.click(screen.getByRole('button', { name: 'Historical · Firebase' }));
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({
      from: '2026-10-01', to: '2026-10-31', source: 'firebase', granularity: 'weekly',
    }));
  } finally {
    window.location.search = originalSearch;
  }
});
