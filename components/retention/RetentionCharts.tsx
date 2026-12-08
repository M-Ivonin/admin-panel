import { Box, Paper, Stack, Tooltip, Typography } from '@mui/material';
import type { RetentionCohort, RetentionCell } from '@/lib/api/retention';
import { numberText, periodText, rateText, retentionMetricDefinition } from '@/lib/retention-report';

const d7Color = '#a990ff';
const d30Color = '#8ccafa';
const percentTicks = [0, 25, 50, 75, 100];
const top = 12;
const bottom = 153;

function connectedPath(points: (RetentionCell | null)[], x: (index: number) => number, y: (value: number) => number) {
  let previous = false;
  return points.map((point, index) => {
    const draw = point?.rate !== null && point?.rate !== undefined;
    const segment = draw ? `${previous ? 'L' : 'M'}${x(index)},${y(point.rate!)}` : '';
    previous = draw;
    return segment;
  }).join(' ');
}

export function RetentionCharts({ cohorts, weekly }: { cohorts: RetentionCohort[]; weekly: boolean }) {
  const seriesLabels = (weekly ? ['W1', 'W2'] : ['D7', 'D30']).map(key => retentionMetricDefinition(key).label);
  const hasPartialReturns = cohorts.some(cohort =>
    (weekly ? cohort.cells.slice(1, 3) : [cohort.d7, cohort.d30])
      .some(cell => cell?.status === 'Partial' && cell.rate !== null));
  const diagonals = cohorts.map(cohort => cohort.cells[0]);
  const maximum = Math.max(1, ...diagonals.map(cell => cell?.denominator ?? 0));
  const countStep = Math.max(1, Math.ceil(maximum / 4));
  const countTicks = Array.from({ length: 5 }, (_, index) => countStep * index);
  const width = Math.max(420, Math.min(600, 48 + cohorts.length * 26));
  const x = (index: number) => 48 + (index + .5) * (width - 54) / Math.max(cohorts.length, 1);
  const y = (value: number, max: number) => bottom - value * (bottom - top) / max;

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', lg: 'repeat(2,minmax(0,1fr))' }, gap: 2 }}>
      {[false, true].map(rates => {
        const title = rates
          ? (weekly ? 'Weekly return rate' : 'Exact-day return rate')
          : 'First opens';
        const ticks = rates ? percentTicks : countTicks;
        const max = ticks[ticks.length - 1];
        return (
          <Paper variant="outlined" key={title} sx={{ p: 2, minWidth: 0 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} mb={1}>
              <Typography component="h2" variant="subtitle1" fontWeight={700}>{title}</Typography>
              {rates ? (
                <Stack direction="row" useFlexGap flexWrap="wrap" gap={1.5}>
                  <Typography variant="caption" sx={{ color: d7Color }}>● {seriesLabels[0]}</Typography>
                  <Typography variant="caption" sx={{ color: d30Color }}>● {seriesLabels[1]}</Typography>
                  {hasPartialReturns && <Typography variant="caption" color="warning.main">Partial period</Typography>}
                </Stack>
              ) : diagonals.some(cell => cell?.status === 'Partial') ? (
                <Typography variant="caption" color="warning.main">Partial period</Typography>
              ) : null}
            </Stack>
            <Box sx={{
              '& svg text': { fontSize: { xs: '18px', sm: '14px', lg: '11px' } },
              '& .secondary-tick': { display: { xs: 'none', sm: 'initial' } },
            }}>
              <svg
                viewBox={`0 0 ${width} 180`}
                style={{ display: 'block', width: '100%' }}
                aria-label={title}
              >
                {ticks.map(value => (
                  <g key={value}>
                    <text x="41" y={y(value, max) + 4} textAnchor="end" fill="currentColor" fontSize="10" opacity=".7">
                      {rates ? `${value}%` : numberText(value)}
                    </text>
                    <line x1="48" x2={width - 6} y1={y(value, max)} y2={y(value, max)} stroke="currentColor" opacity=".18" />
                  </g>
                ))}
                {cohorts.map(({ period }, index) => {
                  const step = Math.max(1, Math.ceil(cohorts.length / (weekly ? 9 : 12)));
                  return index % step === 0 ? (
                    <text key={period.from} className={index / step % 2 === 0 ? undefined : 'secondary-tick'} x={x(index)} y="172" textAnchor="middle" fill="currentColor" fontSize="10" opacity=".7">
                      {weekly ? period.from.slice(5) : new Date(`${period.from}T00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}
                    </text>
                  ) : null;
                })}
                {rates ? (['d7', 'd30'] as const).map((key, series) => {
                  const points = cohorts.map(cohort => weekly ? cohort.cells[series + 1] ?? null : cohort[key]);
                  const color = series === 0 ? d7Color : d30Color;
                  return (
                    <g key={key}>
                      <path d={connectedPath(points, x, value => y(value, max))} fill="none" stroke={color} strokeWidth={2} strokeDasharray={series ? '4 3' : undefined} />
                      {points.map((cell, index) => {
                        if (!cell || cell.rate === null) return null;
                        const partial = cell.status === 'Partial';
                        const detail = `${seriesLabels[series]} · ${periodText(cell.firstOpenPeriod)} · ${rateText(cell.rate)} · ${numberText(cell.retained ?? 0)} of ${numberText(cell.denominator ?? 0)} returned${partial ? ' · Partial period' : ''}`;
                        return (
                          <Tooltip key={index} title={detail} arrow>
                            <circle tabIndex={0} aria-label={detail} cx={x(index)} cy={y(cell.rate, max)}
                              r={series === 0 || partial ? 5 : 2.75} fill={series === 0 || partial ? 'transparent' : color}
                              stroke={color} strokeWidth={series === 0 || partial ? 2 : 0} strokeDasharray={partial ? '2 2' : undefined} />
                          </Tooltip>
                        );
                      })}
                    </g>
                  );
                }) : diagonals.map((cell, index) => {
                  if (!cell || (cell.status !== 'Observed' && cell.status !== 'Partial') || cell.denominator === null) return null;
                  const barWidth = Math.min(25, (width - 54) / Math.max(cohorts.length, 1) * .62);
                  const detail = `${periodText(cell.firstOpenPeriod)} · ${numberText(cell.denominator)} new · ${cell.status}`;
                  return (
                    <Tooltip key={index} title={detail} arrow>
                      <rect tabIndex={0} aria-label={detail}
                        x={x(index) - barWidth / 2} y={y(cell.denominator, max)} width={barWidth} height={bottom - y(cell.denominator, max)}
                        rx="2" fill={d7Color} fillOpacity={cell.status === 'Partial' ? .42 : .9}
                        stroke={cell.status === 'Partial' ? d7Color : undefined} strokeDasharray="3 2" />
                    </Tooltip>
                  );
                })}
              </svg>
            </Box>
          </Paper>
        );
      })}
    </Box>
  );
}
