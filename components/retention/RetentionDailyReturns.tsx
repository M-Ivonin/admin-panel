import { useId, useState } from 'react';
import {
  Box, Button, ListSubheader, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import type { RetentionReport } from '@/lib/api/retention';
import { numberText, periodText, rateText, retentionMetricDefinition } from '@/lib/retention-report';
import { RetentionFormula } from './RetentionFormula';

const groups = [
  { label: 'Exact day', metrics: [1, 7, 14, 30, 60, 90, 180, 365].map(day => retentionMetricDefinition(`D${day}`)) },
  { label: 'Within a period', metrics: [7, 30].map(day => retentionMetricDefinition(`Within D${day}`)) },
  { label: '7-day windows', metrics: Array.from({ length: 12 }, (_, index) => retentionMetricDefinition(`Elapsed W${index + 1}`)) },
];
const returnMetrics = groups.flatMap(group => group.metrics);
const summaryKeys = ['D1', 'D7', 'D30'];
const summaryMetrics = returnMetrics.filter(({ key }) => summaryKeys.includes(key));
const datePageSize = 7;

export function RetentionDailyReturns({ breakdown, timezone }: { breakdown: RetentionReport['breakdown']; timezone: RetentionReport['timezone'] }) {
  const headingId = useId();
  const datesId = useId();
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState('D1');
  const [visibleDates, setVisibleDates] = useState(datePageSize);
  const metricsByKey = new Map(breakdown.map(metric => [metric.key, metric]));
  const hasSummary = summaryMetrics.some(({ key }) => metricsByKey.get(key)?.rate != null);
  const hasDates = returnMetrics.some(({ key }) => metricsByKey.get(key)?.cells.length);
  const active = returnMetrics.find(({ key }) => key === selected) ?? returnMetrics[0];
  const cells = expanded ? metricsByKey.get(active.key)?.cells ?? [] : [];
  const dates = [...cells].reverse().sort((a, b) => Number(b.status === 'Observed') - Number(a.status === 'Observed'));

  function toggleDates() {
    setExpanded(!expanded);
    setVisibleDates(datePageSize);
  }

  return (
    <Paper component="section" variant="outlined" aria-labelledby={headingId} sx={{ px: 1.5, py: 1 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
        <Typography id={headingId} component="h2" variant="subtitle1" fontWeight={700}>Daily returns</Typography>
        {hasDates && (
          <Button size="small" onClick={toggleDates} aria-expanded={expanded} aria-controls={datesId}>
            {expanded ? 'Hide dates' : 'By date'}
          </Button>
        )}
      </Stack>
      {!hasSummary ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: .25 }}>
          {hasDates ? 'No confirmed rates for D1, D7 or D30.' : 'Daily return data is not available yet.'}
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.5, py: .5 }}>
          {summaryMetrics.map(({ key, label, formula }) => {
            const metric = metricsByKey.get(key);
            return (
              <Box key={key}>
                <Typography variant="body2" fontWeight={650}>{label}</Typography>
                <Stack direction="row" alignItems="center" flexWrap="wrap" gap={0.5}>
                  {metric && metric.rate !== null ? (
                    <Typography variant="body1" fontWeight={700}>{rateText(metric.rate)}</Typography>
                  ) : (
                    <Typography variant="body2" color="text.secondary">Unavailable</Typography>
                  )}
                  <RetentionFormula label={label} formula={formula} />
                </Stack>
                {metric && metric.rate !== null ? (
                  <Typography variant="caption" color="text.secondary">
                    {numberText(metric.retained)} of {numberText(metric.denominator)} returned
                  </Typography>
                ) : null}
              </Box>
            );
          })}
        </Box>
      )}
      <Box id={datesId} hidden={!expanded || !hasDates}>
        {expanded && hasDates && (
          <Stack gap={1} sx={{ mt: 1, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
            <TextField select label="Metric" size="small" value={active.key} sx={{ alignSelf: 'flex-start', width: 'min(100%, 280px)' }}
              onChange={event => { setSelected(event.target.value); setVisibleDates(datePageSize); }}>
              {groups.flatMap(group => [
                <ListSubheader key={group.label}>{group.label}</ListSubheader>,
                ...group.metrics.map(({ key, label }) => <MenuItem key={key} value={key}>{label}</MenuItem>),
              ])}
            </TextField>
            <Typography variant="caption" color="text.secondary">{active.formula}</Typography>
            {dates.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Data for this metric is unavailable.</Typography>
            ) : (
              <TableContainer>
                <Table size="small" aria-label={`${active.label} by date`} sx={{ '& th, & td': { px: { xs: .75, sm: 1.5 } } }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>First open ({timezone})</TableCell>
                      <TableCell>Return period ({timezone})</TableCell>
                      <TableCell>Returned</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {dates.slice(0, visibleDates).map(cell => (
                      <TableRow key={cell.firstOpenPeriod.from}>
                        <TableCell component="th" scope="row">{periodText(cell.firstOpenPeriod)}</TableCell>
                        <TableCell>{periodText(cell.activityPeriod)}</TableCell>
                        <TableCell>
                          {cell.status === 'Observed' && cell.retained !== null && cell.denominator !== null && cell.rate !== null
                            ? `${numberText(cell.retained)} of ${numberText(cell.denominator)} (${rateText(cell.rate)})`
                            : cell.status}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            {dates.length > visibleDates && (
              <Button size="small" onClick={() => setVisibleDates(visibleDates + datePageSize)} sx={{ alignSelf: 'flex-start' }}>
                Show more dates
              </Button>
            )}
          </Stack>
        )}
      </Box>
    </Paper>
  );
}
