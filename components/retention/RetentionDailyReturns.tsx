import { useId, useState } from 'react';
import {
  Box, Button, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import type { RetentionReport } from '@/lib/api/retention';
import { numberText, periodText, rateText } from '@/lib/retention-report';

const dailyMetrics = [
  { key: 'D1', label: 'Next day (D1)' },
  { key: 'D7', label: 'Day 7 (D7)' },
  { key: 'D30', label: 'Day 30 (D30)' },
];
const datePageSize = 7;

export function RetentionDailyReturns({ breakdown, timezone }: { breakdown: RetentionReport['breakdown']; timezone: RetentionReport['timezone'] }) {
  const headingId = useId();
  const datesId = useId();
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState('D1');
  const [visibleDates, setVisibleDates] = useState(datePageSize);
  const summary = dailyMetrics.map(({ key, label }) => ({ key, label, metric: breakdown.find(item => item.key === key) }));
  const available = summary.filter(({ metric }) => metric != null && metric.rate !== null);
  const active = available.find(({ key }) => key === selected) ?? available[0];
  const dates = expanded && active?.metric
    ? active.metric.cells.filter(cell => cell.status === 'Observed' && cell.rate !== null).reverse()
    : [];

  function toggleDates() {
    setExpanded(!expanded);
    setVisibleDates(datePageSize);
  }

  return (
    <Paper component="section" variant="outlined" aria-labelledby={headingId} sx={{ px: 1.5, py: 1 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
        <Typography id={headingId} component="h2" variant="subtitle1" fontWeight={700}>Daily returns</Typography>
        {active && (
          <Button size="small" onClick={toggleDates} aria-expanded={expanded} aria-controls={datesId}>
            {expanded ? 'Hide dates' : 'By date'}
          </Button>
        )}
      </Stack>
      {!active ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: .25 }}>
          Daily return data is not available yet.
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.5, py: .5 }}>
          {summary.map(({ key, label, metric }) => (
            <Box key={key}>
              <Typography variant="body2" fontWeight={650}>{label}</Typography>
              {metric && metric.rate !== null ? (
                <>
                  <Typography variant="body1" fontWeight={700}>{rateText(metric.rate)}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {numberText(metric.retained)} of {numberText(metric.denominator)} returned
                  </Typography>
                </>
              ) : (
                <Typography variant="body2" color="text.secondary">Unavailable</Typography>
              )}
            </Box>
          ))}
        </Box>
      )}
      <Box id={datesId} hidden={!expanded || !active}>
        {expanded && active && (
          <Stack gap={1} sx={{ mt: 1, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
            {available.length > 1 && (
              <TextField select label="Metric" size="small" value={active.key} sx={{ alignSelf: 'flex-start', minWidth: 148 }}
                onChange={event => { setSelected(event.target.value); setVisibleDates(datePageSize); }}>
                {available.map(({ key, label }) => <MenuItem key={key} value={key}>{label}</MenuItem>)}
              </TextField>
            )}
            <TableContainer>
              <Table size="small" aria-label={`${active.label} by date`} sx={{ '& th, & td': { px: { xs: .75, sm: 1.5 } } }}>
                <TableHead><TableRow><TableCell>First open ({timezone})</TableCell><TableCell>Return date ({timezone})</TableCell><TableCell>Returned</TableCell></TableRow></TableHead>
                <TableBody>
                  {dates.slice(0, visibleDates).map(cell => (
                    <TableRow key={cell.firstOpenPeriod.from}>
                      <TableCell component="th" scope="row">{periodText(cell.firstOpenPeriod)}</TableCell>
                      <TableCell>{periodText(cell.activityPeriod)}</TableCell>
                      <TableCell>{numberText(cell.retained ?? 0)} of {numberText(cell.denominator ?? 0)}{cell.rate !== null && ` (${rateText(cell.rate)})`}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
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
