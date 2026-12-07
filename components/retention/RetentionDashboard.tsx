'use client';

import { useState, type FormEvent } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, LinearProgress,
  MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import { DownloadOutlined, ExpandMore } from '@mui/icons-material';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import type { RetentionCell, RetentionFilters, RetentionMetric, RetentionReport, RetentionSource } from '@/lib/api/retention';
import { cellDescription, numberText, periodText, rateText, retentionCsv, retentionFilterError } from '@/lib/retention-report';
import { countryCodeOptions } from '@/modules/match-ranking/country-scopes';
import { RetentionCharts } from './RetentionCharts';
import { RetentionCohortTable } from './RetentionCohortTable';
import { useRetentionReport } from './useRetentionReport';

const titles: Record<string, string> = {
  D7: 'Returned on day 7', D30: 'Returned on day 30', M1: 'Returned next month',
  M2: 'Month 2', M3: 'Month 3', M6: 'Month 6', M12: 'Month 12',
};

function exportReport(report: RetentionReport) {
  const url = URL.createObjectURL(new Blob([retentionCsv(report)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `sirbro-retention-${report.source === 'firebase' ? 'firebase-' : ''}${report.filters.granularity}-${report.filters.from}-${report.filters.to}.csv`;
  try {
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Filters({ applied, apply }: { applied: RetentionFilters; apply: (value: RetentionFilters) => void }) {
  const [draft, setDraft] = useState(applied);
  const [error, setError] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  function submit(event: FormEvent) {
    event.preventDefault();
    const failure = retentionFilterError(draft, today);
    setError(failure);
    if (!failure) apply({ ...draft, granularity: applied.granularity });
  }
  return (
    <Paper variant="outlined" component="form" onSubmit={submit} sx={{ p: 2 }}>
      <Typography component="h2" variant="subtitle1" fontWeight={700} mb={1.5}>First open dates (UTC)</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', md: 'repeat(4,minmax(0,1fr)) auto' }, gap: 1.5 }}>
        {(['from', 'to'] as const).map(field => (
          <TextField key={field} label={field === 'from' ? 'From' : 'To'} type="date" size="small"
            value={draft[field]} onChange={event => setDraft({ ...draft, [field]: event.target.value })}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today, required: true } }} fullWidth />
        ))}
        <TextField select label="Platform" size="small" value={draft.platform}
          onChange={event => setDraft({ ...draft, platform: event.target.value as RetentionFilters['platform'] })}>
          <MenuItem value="all">All platforms</MenuItem>
          <MenuItem value="android">Android</MenuItem>
          <MenuItem value="ios">iOS</MenuItem>
        </TextField>
        <TextField select label="Country" size="small" value={draft.country}
          onChange={event => setDraft({ ...draft, country: event.target.value })}>
          <MenuItem value="all">All countries</MenuItem>
          <MenuItem value="Unknown">Unknown</MenuItem>
          {!['all', 'Unknown'].includes(draft.country) && !countryCodeOptions.some(option => option.countryCodes[0] === draft.country)
            ? <MenuItem value={draft.country}>{draft.country}</MenuItem> : null}
          {countryCodeOptions.map(option => (
            <MenuItem key={option.id} value={option.countryCodes[0]}>{option.label}</MenuItem>
          ))}
        </TextField>
        <Button type="submit" variant="outlined" sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}>Apply filters</Button>
      </Box>
      {error && <Alert severity="warning" sx={{ mt: 1.5 }}>{error}</Alert>}
    </Paper>
  );
}

function Coverage({ snapshot }: { snapshot: RetentionReport['snapshot'] }) {
  return (
    <Accordion disableGutters variant="outlined" sx={{ '&:before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMore />}>
        <Stack direction="row" useFlexGap flexWrap="wrap" columnGap={2} rowGap={.25}>
          <Typography variant="body2" fontWeight={700}>Data coverage</Typography>
          <Typography variant="body2" color="text.secondary">
            Updated {snapshot.refreshedAt ? `${snapshot.refreshedAt.slice(0, 16).replace('T', ' ')} UTC` : '—'}
          </Typography>
          <Typography variant="body2" color="text.secondary">Latest complete day {snapshot.completeThrough ?? '—'}</Typography>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        <Stack gap={1.25}>
          {snapshot.coverage.map(row => (
            <Box key={row.platform}>
              <Typography variant="subtitle2">{row.platform === 'ios' ? 'iOS' : 'Android'}</Typography>
              {(['acquisition', 'activity'] as const).map(key => (
                <Typography key={key} variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                  {key === 'acquisition' ? 'First opens' : 'Returns'} · Earliest confirmed {row[key].earliest ?? '—'}
                  {' · Gaps '}{row[key].gaps.length ? row[key].gaps.map(periodText).join(', ') : '—'}
                </Typography>
              ))}
            </Box>
          ))}
          <Typography variant="body2" color="text.secondary">
            Returns can come from either platform. Anonymous reinstalls can count as separate users until an account link is confirmed.
          </Typography>
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}

function Metric({ metric, compact = false }: { metric: RetentionMetric; compact?: boolean }) {
  return (
    <Box sx={{ p: compact ? 1.5 : 2, minWidth: 0 }}>
      <Typography component="h2" variant={compact ? 'caption' : 'body2'} fontWeight={700}>{titles[metric.key]}</Typography>
      <Typography variant={compact ? 'h6' : 'h4'} fontWeight={750} sx={{ my: .35 }}>
        {metric.rate === null ? '—' : rateText(metric.rate)}
      </Typography>
      <Typography variant="caption" display="block" color="text.secondary">
        {metric.rate === null ? metric.status : `${numberText(metric.retained)} of ${numberText(metric.denominator)} returned`}
      </Typography>
      <Typography variant="caption" display="block" color="text.secondary">
        {metric.latest ? `Latest mature cohort ${periodText(metric.latest)}` : 'No mature cohort'}
      </Typography>
    </Box>
  );
}

function BreakdownValue({ cell }: { cell: RetentionCell }) {
  const actual = cell.status === 'Observed' || cell.status === 'Partial';
  const detail = cellDescription(cell, 'Offset');
  return (
    <Tooltip title={detail} placement="top" arrow>
      <Box component="span" tabIndex={0} aria-label={detail} sx={{ display: 'inline-block', whiteSpace: 'nowrap', py: .25 }}>
        {actual && cell.rate !== null ? (
          <>
            <Typography component="span" variant="body2" fontWeight={700}>{rateText(cell.rate)}</Typography>
            {' '}
            <Typography component="span" variant="caption" color="text.secondary">{numberText(cell.retained ?? 0)}</Typography>
          </>
        ) : null}
        {cell.status !== 'Observed' && (
          <Typography component="span" display="block" variant="caption" color={cell.status === 'Partial' ? 'warning.main' : 'text.secondary'}>
            {cell.status}
          </Typography>
        )}
      </Box>
    </Tooltip>
  );
}

function MetricBreakdown({ breakdown }: { breakdown: RetentionReport['breakdown'] }) {
  const [selected, select] = useState('D1');
  const metric = breakdown.find(item => item.key === selected) ?? breakdown[0];
  return (
    <Accordion disableGutters variant="outlined">
      <AccordionSummary expandIcon={<ExpandMore />}>Metric breakdown</AccordionSummary>
      <AccordionDetails>
        <TextField select label="Metric" size="small" value={metric?.key ?? ''} onChange={event => select(event.target.value)} sx={{ minWidth: 160, mb: 1.5 }}>
          {breakdown.map(item => <MenuItem key={item.key} value={item.key}>
            {item.key.startsWith('M') ? `Calendar ${item.key}` : item.key}
          </MenuItem>)}
        </TextField>
        {metric && <TableContainer sx={{ maxHeight: 360 }}>
          <Table size="small" stickyHeader>
            <TableHead><TableRow><TableCell>First opens (UTC)</TableCell><TableCell>Activity (UTC)</TableCell><TableCell>Return rate</TableCell></TableRow></TableHead>
            <TableBody>
              {metric.cells.map(cell => <TableRow key={cell.firstOpenPeriod.from}>
                <TableCell>{periodText(cell.firstOpenPeriod)}</TableCell>
                <TableCell>{periodText(cell.activityPeriod)}</TableCell>
                <TableCell><BreakdownValue cell={cell} /></TableCell>
              </TableRow>)}
            </TableBody>
          </Table>
        </TableContainer>}
      </AccordionDetails>
    </Accordion>
  );
}

export function RetentionDashboard() {
  const { applied, apply, report, error, loading } = useRetentionReport();
  const historical = (report ? report.source : applied?.source) === 'firebase';
  function selectSource(source: RetentionSource) {
    if (!applied) return;
    const archive = report?.firebaseHistory;
    const params = new URLSearchParams(window.location.search);
    const useArchive = source === 'firebase' && archive &&
      ((!params.has('from') && !params.has('to')) || applied.to < archive.from || applied.from > archive.to);
    const range = useArchive ? archive : {};
    apply({ ...applied, ...range, source,
      granularity: source === 'firebase' ? 'weekly' : applied.granularity });
  }
  return (
    <Box sx={{ minWidth: 0 }}>
      <AdminPageHeader title="App retention" subtitle="SirBro · UTC" showBack={false} maxWidth={1440}
        actions={<Button variant="contained" size="small" startIcon={<DownloadOutlined />}
          disabled={!report} onClick={() => report && exportReport(report)}>Export CSV</Button>} />
      <Stack component="main" gap={2} sx={{ maxWidth: 1440, mx: 'auto', p: { xs: 2, md: 3 }, minWidth: 0 }}>
        {(report?.firebaseHistory || historical) && (
          <ToggleButtonGroup exclusive size="small" value={historical ? 'firebase' : 'sirbro'}
            aria-label="Retention source" onChange={(_, source: RetentionSource | null) => source && selectSource(source)}
            sx={{ alignSelf: 'flex-start' }}>
            <ToggleButton value="sirbro">SirBro activity</ToggleButton>
            <ToggleButton value="firebase">Historical · Firebase</ToggleButton>
          </ToggleButtonGroup>
        )}
        {applied && <Filters key={`${applied.source ?? 'sirbro'}/${applied.from}/${applied.to}/${applied.platform}/${applied.country}`} applied={applied} apply={apply} />}
        {loading && <LinearProgress aria-label="Loading retention" />}
        {error && <Alert severity="error">{error}</Alert>}
        {report && (
          <>
            {historical ? (
              <Typography variant="body2" color="text.secondary">
                Firebase history · First opens and return sessions on the same installation. Return rates use complete UTC weeks.
              </Typography>
            ) : <Coverage snapshot={report.snapshot} />}
            {!report.snapshot.refreshedAt && <Alert severity="info">No retention snapshot is available yet.</Alert>}
            {!historical && <>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3,minmax(0,1fr))' }, gap: 1.5 }}>
                {report.headlines.slice(0, 3).map(metric => <Paper variant="outlined" key={metric.key}><Metric metric={metric} /></Paper>)}
              </Box>
              <Paper variant="outlined" sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', sm: 'repeat(4,minmax(0,1fr))' } }}>
                {report.headlines.slice(3).map(metric => <Metric key={metric.key} metric={metric} compact />)}
              </Paper>
              <ToggleButtonGroup exclusive value={report.filters.granularity} size="small" aria-label="Cohort grouping"
                onChange={(_, granularity: RetentionFilters['granularity'] | null) => {
                  if (granularity && applied) apply({ ...applied, granularity });
                }} sx={{ alignSelf: 'flex-start' }}>
                <ToggleButton value="monthly">Monthly</ToggleButton>
                <ToggleButton value="weekly">Weekly</ToggleButton>
              </ToggleButtonGroup>
            </>}
            <RetentionCharts cohorts={report.cohorts} weekly={report.filters.granularity === 'weekly'} historical={historical} />
            <RetentionCohortTable key={report.source ?? 'sirbro'} report={report} />
            {!historical && <MetricBreakdown breakdown={report.breakdown} />}
          </>
        )}
      </Stack>
    </Box>
  );
}
