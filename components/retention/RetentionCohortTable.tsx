import { useState } from 'react';
import { ChevronLeft, ChevronRight } from '@mui/icons-material';
import {
  Box, IconButton, Paper, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Tooltip, Typography,
} from '@mui/material';
import type { Period, RetentionCell, RetentionReport } from '@/lib/api/retention';
import { cellDescription, numberText, periodText, rateText } from '@/lib/retention-report';

const pageSize = 12;
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const weekFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function calendarLabel(period: Period, weekly: boolean) {
  const start = new Date(period.from);
  if (!weekly) return monthFormat.format(start);
  const end = new Date(period.to);
  const from = weekFormat.format(start);
  return start.getUTCMonth() === end.getUTCMonth()
    ? `${from}–${end.getUTCDate()}`
    : `${from} – ${weekFormat.format(end)}`;
}

function PeriodPager({ label, labelRange, canGoBack, canGoForward, onBack, onForward }: {
  label: string;
  labelRange: string;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
}) {
  return (
    <Stack direction="row" alignItems="center" spacing={0.25} role="group" aria-label={label}>
      <IconButton size="small" aria-label={`Previous ${label}`} disabled={!canGoBack} onClick={onBack}>
        <ChevronLeft fontSize="small" />
      </IconButton>
      <Typography variant="caption" color="text.secondary" aria-live="polite">
        {labelRange}
      </Typography>
      <IconButton size="small" aria-label={`Next ${label}`} disabled={!canGoForward} onClick={onForward}>
        <ChevronRight fontSize="small" />
      </IconButton>
    </Stack>
  );
}

function CohortCellValue({ cell, weekly }: { cell: RetentionCell; weekly: boolean }) {
  const visible = cell.status === 'Observed' || cell.status === 'Partial';
  const count = cell.offset === 0 ? cell.denominator : cell.retained;
  const detail = cellDescription(cell, weekly ? 'W' : 'M');
  return (
    <Tooltip title={detail} placement="top" arrow>
      <Box component="span" tabIndex={0} aria-label={detail}
        sx={{ display: 'inline-block', lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>
        {visible && count !== null ? (
          <>
            <Typography component="span" display="block" sx={{ fontSize: '0.75rem', lineHeight: 'inherit', fontWeight: cell.offset === 0 ? 700 : 500 }}>
              {numberText(count)}
              {cell.status === 'Partial' && <Box component="span" sx={{ color: 'warning.main' }}> *</Box>}
            </Typography>
            <Typography component="span" display="block" color="text.secondary" sx={{ fontSize: '0.6875rem', lineHeight: 'inherit' }}>
              {cell.offset === 0 ? 'new' : cell.rate === null ? null : rateText(cell.rate)}
            </Typography>
          </>
        ) : (
          <Typography component="span" color="text.secondary" sx={{ fontSize: '0.6875rem', lineHeight: 'inherit' }}>
            {cell.status}
          </Typography>
        )}
      </Box>
    </Tooltip>
  );
}

export function RetentionCohortTable({ report }: { report: RetentionReport }) {
  const [cohortPage, setCohortPage] = useState(0);
  const [activityPage, setActivityPage] = useState(0);
  const weekly = report.filters.granularity === 'weekly';
  const end = report.cohorts.length - cohortPage * pageSize;
  const rows = report.cohorts.slice(Math.max(0, end - pageSize), end).map(cohort => ({
    period: cohort.period,
    // The acquisition filter can clip the dates inside M0/W0. The header
    // still uses the full calendar period, shared by every row.
    byPeriod: new Map(cohort.cells.map(cell => [
      cell.offset === 0 ? cohort.period.from : cell.activityPeriod.from, cell,
    ])),
  }));
  const periods = new Map<string, Period>();
  for (const { period, byPeriod } of rows) {
    periods.set(period.from, period);
    for (const cell of byPeriod.values()) {
      if (cell.offset > 0) periods.set(cell.activityPeriod.from, cell.activityPeriod);
    }
  }

  const columnStart = activityPage * pageSize;
  const columns = Array.from(periods.values())
    .sort((a, b) => a.from.localeCompare(b.from))
    .slice(columnStart, columnStart + pageSize);
  const hasPartial = rows.some(row => columns.some(column => row.byPeriod.get(column.from)?.status === 'Partial'));

  function moveCohorts(page: number) {
    setCohortPage(page);
    setActivityPage(0);
  }

  const stickyColumn = { position: 'sticky', left: 0, bgcolor: 'background.paper', zIndex: 1 } as const;
  const calendarRange = (from: Period, to: Period) => weekly
    ? periodText({ from: from.from, to: to.to })
    : `${calendarLabel(from, false)} – ${calendarLabel(to, false)}`;

  return (
    <Paper variant="outlined" sx={{ minWidth: 0 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" useFlexGap flexWrap="wrap" gap={1} sx={{ px: 1.5, py: 1 }}>
        <Box>
          <Typography component="h2" variant="subtitle1" fontWeight={700}>Cohort retention</Typography>
          {report.timezone === 'UTC' && rows.some(row => Array.from(row.byPeriod.values()).some(cell => cell.timeZone)) && (
            <Typography variant="caption" color="text.secondary">
              UTC+03:00 applies where shown in cell details.
            </Typography>
          )}
        </Box>
        {rows.length > 0 && (
          <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>
            {report.cohorts.length > pageSize && (
              <PeriodPager label="cohorts"
                labelRange={`Cohorts · ${calendarRange(rows[0].period, rows[rows.length - 1].period)}`}
                canGoBack={end > pageSize} canGoForward={cohortPage > 0}
                onBack={() => moveCohorts(cohortPage + 1)} onForward={() => moveCohorts(cohortPage - 1)} />
            )}
            {periods.size > pageSize && (
              <PeriodPager label="activity periods"
                labelRange={`Activity · ${calendarRange(columns[0], columns[columns.length - 1])}`}
                canGoBack={activityPage > 0} canGoForward={columnStart + pageSize < periods.size}
                onBack={() => setActivityPage(activityPage - 1)} onForward={() => setActivityPage(activityPage + 1)} />
            )}
          </Stack>
        )}
      </Stack>
      <TableContainer tabIndex={0} role="region" aria-label="Scrollable cohort table" sx={{ maxHeight: 'max(260px, 70vh)' }}>
        <Table size="small" stickyHeader aria-label="Cohort retention"
          sx={{ tableLayout: 'fixed', minWidth: 110 + columns.length * 62 }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ ...stickyColumn, width: 110, zIndex: 3, px: 1, py: 0.5, fontSize: '0.75rem', lineHeight: 1.2 }}>
                First open cohort
              </TableCell>
              {columns.map(period => (
                <TableCell key={period.from} align="center" sx={{ px: 0.5, py: 0.5, fontSize: '0.75rem', lineHeight: 1.2 }}>
                  <Tooltip title={periodText(period)} describeChild>
                    <Box component="span">{calendarLabel(period, weekly)}</Box>
                  </Tooltip>
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map(({ period, byPeriod }) => (
              <TableRow key={period.from}>
                <TableCell component="th" scope="row" sx={{ ...stickyColumn, px: 1, py: 0.3, fontSize: '0.75rem' }}>
                  <Tooltip title={periodText(byPeriod.get(period.from)?.firstOpenPeriod ?? period)} describeChild arrow>
                    <Box component="span" tabIndex={0}>{calendarLabel(period, weekly)}</Box>
                  </Tooltip>
                </TableCell>
                {columns.map(column => {
                  const cell = byPeriod.get(column.from);
                  return (
                    <TableCell key={column.from} align="center" sx={{
                      height: 32, px: 0.5, py: 0.25,
                      bgcolor: cell?.offset === 0 ? 'action.selected'
                        : cell?.status === 'Observed' ? `rgba(153,121,255,${0.08 + (cell.rate ?? 0) / 400})`
                          : undefined,
                    }}>
                      {cell && <CohortCellValue cell={cell} weekly={weekly} />}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {hasPartial && (
        <Typography component="p" variant="caption" color="text.secondary" sx={{ px: 1.5, py: 0.5, m: 0 }}>
          * Partial period · Counts and rates use the dates with data.
        </Typography>
      )}
    </Paper>
  );
}
