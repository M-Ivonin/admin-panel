import { fireEvent, render, screen, within } from '@testing-library/react';
import { UpdatedHomeAnalyticsSection } from '@/components/updated-home-analytics/UpdatedHomeAnalyticsSection';
import type { UpdatedHomeDashboardBlock } from '@/lib/api/updated-home-analytics';

const completeness = { isComplete: true, reason: null };

function metric(
  key: string,
  rows: Array<[Record<string, string>, number | null]>,
  unit = 'events'
): UpdatedHomeDashboardBlock['metrics'][number] {
  return {
    definition: {
      key,
      numerator: 'Recorded facts',
      denominator: null,
      window: 'Selected range',
      grouping: [],
      nullTreatment: 'N/A when unknown',
    },
    values: rows.map(([dimensions, value]) => ({
      dimensions,
      value,
      unit,
      numerator: value,
      denominator: null,
      formula: { numerator: 'Recorded facts', denominator: null },
      completeness,
      naReason: null,
    })),
  };
}

function renderReport(metrics: UpdatedHomeDashboardBlock['metrics']) {
  render(
    <UpdatedHomeAnalyticsSection
      label="Live Predictions"
      dashboards={[
        {
          id: 14,
          name: 'Live Predictions activity',
          definitionVersion: 'updated-home-dashboards-v1.1',
          observationCompleteness: completeness,
          dimensions: [],
          metrics,
        },
      ]}
    />
  );
}

test('pairs event totals with accounts and keeps detailed breakdowns closed', () => {
  const action = 'live_predictions_detail_opened';
  renderReport([
    metric('live_prediction_activity_count', [[{ action }, 109]]),
    metric('live_prediction_activity_accounts', [[{ action }, 10]], 'users'),
    metric('live_prediction_detail_entry', [
      [{ entrySource: 'home', access: 'locked' }, 11],
      [{ entrySource: 'home', access: 'unlocked' }, 58],
      [{ entrySource: 'feed', access: 'locked' }, 1],
      [{ entrySource: 'match', access: 'locked' }, null],
      [{ entrySource: 'match', access: 'unlocked' }, 5],
    ]),
    metric(
      'live_prediction_daily_activity',
      [[{ day: '2026-12-06', action }, 3]],
      'users'
    ),
  ]);

  const table = screen.getByRole('table', { name: 'Activity' });
  const row = within(table).getByRole('row', {
    name: 'Prediction details opened 109 10',
  });
  expect(within(row).getAllByRole('cell')).toHaveLength(2);
  expect(screen.queryByText('2026-12-06')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'By day' })).toHaveAttribute(
    'aria-expanded',
    'false'
  );

  fireEvent.click(screen.getByRole('button', { name: 'Opening sources' }));
  const sources = screen.getByRole('table', { name: 'Opening sources' });
  expect(
    within(sources).getByRole('row', { name: 'Home 58 11' })
  ).toBeVisible();
  expect(within(sources).getByRole('row', { name: 'Feed 0 1' })).toBeVisible();
  expect(
    within(sources).getByRole('row', { name: 'Match 5 N/A' })
  ).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'By day' }));
  expect(
    screen.getByRole('row', { name: '2026-12-06 Prediction details opened 3' })
  ).toBeVisible();
});

test('ranks each type of content separately and reveals additional entries on request', () => {
  renderReport([
    metric('live_prediction_content_views', [
      [{ fixtureId: '1001' }, 1],
      [{ fixtureId: '1002' }, 9],
      [{ fixtureId: '1003' }, 8],
      [{ fixtureId: '1004' }, 7],
      [{ fixtureId: '1005' }, 6],
      [{ fixtureId: '1006' }, 5],
      [{ fixtureId: 'unknown' }, 12],
      [{ leagueId: '7' }, 4],
      [{ market: 'FT_BTTS' }, 3],
    ]),
  ]);
  fireEvent.click(screen.getByRole('button', { name: 'Viewed content' }));
  const matches = screen.getByRole('table', { name: 'Matches' });
  expect(within(matches).getByRole('row', { name: '1002 9' })).toBeVisible();
  expect(
    within(matches).getByRole('row', { name: 'Unknown 12' })
  ).toBeVisible();
  expect(within(matches).queryByText('1001')).not.toBeInTheDocument();
  expect(
    within(screen.getByRole('table', { name: 'Leagues' })).getByText('7')
  ).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Show 1 more match' }));
  expect(within(matches).getByRole('row', { name: '1001 1' })).toBeVisible();
});
