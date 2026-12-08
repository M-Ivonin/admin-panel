'use client';

import { useState, type FormEvent } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, LinearProgress,
  MenuItem, Paper, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { DownloadOutlined, ExpandMore } from '@mui/icons-material';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import type { RetentionFilters, RetentionMetric, RetentionReport } from '@/lib/api/retention';
import { dashboardRetentionMetrics, numberText, periodText, rateText, retentionCalendarTime, retentionCsv, retentionFilterError, retentionMetricDefinition, RETENTION_TIME_ZONE } from '@/lib/retention-report';
import { countryCodeOptions } from '@/modules/match-ranking/country-scopes';
import { RetentionCharts } from './RetentionCharts';
import { RetentionCohortTable } from './RetentionCohortTable';
import { RetentionDailyReturns } from './RetentionDailyReturns';
import { RetentionFormula } from './RetentionFormula';
import { useRetentionReport } from './useRetentionReport';

function exportReport(report: RetentionReport) {
  const url = URL.createObjectURL(new Blob([retentionCsv(report)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `sirbro-retention-${report.filters.granularity}-${report.filters.from}-${report.filters.to}.csv`;
  try {
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Filters({ applied, apply, timezone }: { applied: RetentionFilters; apply: (value: RetentionFilters) => void; timezone: RetentionReport['timezone'] }) {
  const [draft, setDraft] = useState(applied);
  const [error, setError] = useState<string | null>(null);
  const today = retentionCalendarTime(new Date(), timezone).slice(0, 10);
  function submit(event: FormEvent) {
    event.preventDefault();
    const failure = retentionFilterError(draft, today);
    setError(failure);
    if (!failure) apply({ ...draft, granularity: applied.granularity });
  }
  return (
    <Paper variant="outlined" component="form" onSubmit={submit} sx={{ p: 2 }}>
      <Typography component="h2" variant="subtitle1" fontWeight={700} mb={1.5}>First open dates ({timezone})</Typography>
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

function Coverage({ snapshot, timezone }: { snapshot: RetentionReport['snapshot']; timezone: RetentionReport['timezone'] }) {
  const updated = snapshot.refreshedAt
    ? `${retentionCalendarTime(new Date(snapshot.refreshedAt), timezone).slice(0, 16).replace('T', ' ')} ${timezone}`
    : '—';
  return (
    <Accordion disableGutters variant="outlined" sx={{ '&:before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMore />}>
        <Stack direction="row" useFlexGap flexWrap="wrap" columnGap={2} rowGap={.25}>
          <Typography variant="body2" fontWeight={700}>Data coverage</Typography>
          <Typography variant="body2" color="text.secondary">
            Updated {updated}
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
  const { label, formula } = retentionMetricDefinition(metric.key);
  return (
    <Box component="article" sx={{ p: compact ? 1.5 : 2, minWidth: 0 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={0.5}>
        <Typography component="h2" variant={compact ? 'caption' : 'body2'} fontWeight={700}>{label}</Typography>
        <RetentionFormula label={label} formula={formula} />
      </Stack>
      <Typography component="p" variant={compact ? 'h6' : 'h4'} fontWeight={750} sx={{ my: .35 }}>
        {metric.rate === null ? '—' : rateText(metric.rate)}
      </Typography>
      <Typography variant="caption" display="block" color="text.secondary">
        {metric.rate === null ? metric.status : `${numberText(metric.retained)} of ${numberText(metric.denominator)} returned`}
      </Typography>
      <Typography variant="caption" display="block" color="text.secondary">
        {metric.latest ? `Latest mature cohort ${periodText(metric.latest)}` : 'No fully observed cohort'}
      </Typography>
    </Box>
  );
}

export function RetentionDashboard() {
  const { applied, apply, report, historyUnavailable, includesHistoricalCohorts, error, loading } = useRetentionReport();
  const timezone = report?.timezone ?? RETENTION_TIME_ZONE;
  const weekly = report?.filters.granularity === 'weekly';
  const metrics = report && dashboardRetentionMetrics(report);
  return (
    <Box sx={{ minWidth: 0 }}>
      <AdminPageHeader title="App retention" subtitle={`SirBro · ${timezone}`} showBack={false} maxWidth={1440}
        actions={<Button variant="contained" size="small" startIcon={<DownloadOutlined />}
          disabled={!report} onClick={() => report && exportReport(report)}>Export CSV</Button>} />
      <Stack component="main" gap={2} sx={{ maxWidth: 1440, mx: 'auto', p: { xs: 2, md: 3 }, minWidth: 0 }}>
        {applied && <Filters key={`${applied.from}/${applied.to}/${applied.platform}/${applied.country}`} applied={applied} apply={apply} timezone={timezone} />}
        {loading && <LinearProgress aria-label="Loading retention" />}
        {error && <Alert severity="error">{error}</Alert>}
        {historyUnavailable && <Alert severity="warning">Historical cohorts could not be loaded.</Alert>}
        {report && metrics && (
          <>
            {!includesHistoricalCohorts && <Coverage snapshot={report.snapshot} timezone={timezone} />}
            {!report.snapshot.refreshedAt && !includesHistoricalCohorts && <Alert severity="info">No retention snapshot is available yet.</Alert>}
            {metrics.primary.length > 0 && (
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3,minmax(0,1fr))' }, gap: 1.5 }}>
                {metrics.primary.map(metric => <Paper variant="outlined" key={metric.key}><Metric metric={metric} /></Paper>)}
              </Box>
            )}
            {metrics.later.length > 0 && (
              <Paper variant="outlined" sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', sm: 'repeat(4,minmax(0,1fr))' } }}>
                {metrics.later.map(metric => <Metric key={metric.key} metric={metric} compact />)}
              </Paper>
            )}
            <ToggleButtonGroup exclusive value={report.filters.granularity} size="small" aria-label="Cohort grouping"
              onChange={(_, granularity: RetentionFilters['granularity'] | null) => {
                if (granularity && applied) apply({ ...applied, granularity });
              }} sx={{ alignSelf: 'flex-start' }}>
              <ToggleButton value="monthly">Monthly</ToggleButton>
              <ToggleButton value="weekly">Weekly</ToggleButton>
            </ToggleButtonGroup>
            <RetentionCharts cohorts={report.cohorts} weekly={weekly} />
            <RetentionCohortTable report={report} />
            <RetentionDailyReturns breakdown={report.breakdown} timezone={timezone} />
          </>
        )}
      </Stack>
    </Box>
  );
}
