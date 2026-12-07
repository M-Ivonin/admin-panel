'use client';

import { useState, type ReactNode } from 'react';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import type {
  UpdatedHomeDashboardBlock,
  UpdatedHomeMetricValue,
} from '@/lib/api/updated-home-analytics';
import { displayLabel, formatMetricValue, metricValues } from './presentation';
import { UpdatedHomeFunnel } from './UpdatedHomeFunnel';

const actions = [
  'live_predictions_panel_impression',
  'live_predictions_feed_opened',
  'live_predictions_detail_opened',
  'live_predictions_history_opened',
  'live_predictions_odds_outcome_selected',
  'live_predictions_unlock_clicked',
  'paywall_viewed',
  'purchase_succeeded',
];
const entrySources = ['home', 'feed', 'match', 'direct_link', 'unknown'];
const contentGroups = [
  { key: 'fixtureId', label: 'Matches', item: 'Match ID', singular: 'match' },
  { key: 'leagueId', label: 'Leagues', item: 'League ID', singular: 'league' },
  { key: 'market', label: 'Markets', item: 'Market', singular: 'market' },
];

/** Pairs values already computed by the backend and keeps detail out of the overview. */
export function LivePredictionsDashboard({
  dashboard,
}: {
  dashboard: UpdatedHomeDashboardBlock;
}) {
  const values = (key: string) => metricValues(dashboard, key);
  const events = values('live_prediction_activity_count');
  const accounts = values('live_prediction_activity_accounts');
  const activityRows = actions.flatMap((action) => {
    const total = events.find((row) => row.dimensions.action === action);
    const users = accounts.find((row) => row.dimensions.action === action);
    return total || users
      ? [
          [
            displayLabel(action),
            formatMetricValue(total),
            formatMetricValue(users),
          ],
        ]
      : [];
  });
  const homeRates = [
    'live_prediction_home_to_feed_rate',
    'live_prediction_home_to_detail_rate',
  ].flatMap((key) =>
    values(key).map((row) => [displayLabel(key), formatMetricValue(row)])
  );
  const entry = values('live_prediction_detail_entry');
  const hasUnknownAccess = entry.some(
    (row) => row.dimensions.access === 'unknown'
  );
  const access = hasUnknownAccess
    ? ['unlocked', 'locked', 'unknown']
    : ['unlocked', 'locked'];
  const sourceRows = entrySources.flatMap((source) => {
    const rows = entry.filter((row) => row.dimensions.entrySource === source);
    const complete =
      dashboard.observationCompleteness.isComplete &&
      rows.every((row) => row.completeness.isComplete);
    return rows.length
      ? [
          [
            displayLabel(source),
            ...access.map((state) => {
              const observed = rows.find(
                (row) => row.dimensions.access === state
              );
              return !observed && complete ? '0' : formatMetricValue(observed);
            }),
          ],
        ]
      : [];
  });
  const content = values('live_prediction_content_views');
  const daily = values('live_prediction_daily_activity')
    .filter(
      (row) =>
        typeof row.dimensions.day === 'string' &&
        typeof row.dimensions.action === 'string'
    )
    .sort(
      (left, right) =>
        String(right.dimensions.day).localeCompare(
          String(left.dimensions.day)
        ) ||
        actions.indexOf(String(left.dimensions.action)) -
          actions.indexOf(String(right.dimensions.action))
    )
    .map((row) => [
      String(row.dimensions.day),
      displayLabel(String(row.dimensions.action)),
      formatMetricValue(row),
    ]);
  const ratios = [
    'live_prediction_detail_opens_per_panel_viewer',
    'live_prediction_unlocks_per_locked_viewer',
  ].flatMap((key) =>
    values(key).map((row) => [displayLabel(key), formatMetricValue(row)])
  );
  const funnel = values('live_prediction_unlock_funnel');

  return (
    <Stack spacing={2}>
      <Stack gap={1}>
        <ReportTable
          label="Activity"
          columns={['Action', 'Events', 'Unique accounts']}
          rows={activityRows}
        />
        {homeRates.length ? (
          <Stack direction="row" gap={2} flexWrap="wrap" useFlexGap>
            {homeRates.map(([label, rate]) => (
              <Typography
                key={label}
                variant="body2"
                sx={{ color: '#C8C8CA', fontSize: 12 }}
              >
                {label} ·{' '}
                <Box component="strong" sx={{ color: '#F5F5F5' }}>
                  {rate}
                </Box>
              </Typography>
            ))}
          </Stack>
        ) : null}
      </Stack>
      {funnel.length ? (
        <UpdatedHomeFunnel
          title={displayLabel('live_prediction_unlock_funnel')}
          meta="Locked detail viewers · same checkout flow"
          values={funnel}
        />
      ) : null}
      <Stack>
        <ReportDetails title="Opening sources">
          <ReportTable
            label="Opening sources"
            columns={['Source', ...access.map(displayLabel)]}
            rows={sourceRows}
          />
        </ReportDetails>
        <ReportDetails title="Viewed content">
          <Box
            sx={{
              display: 'grid',
              gap: 2,
              gridTemplateColumns: {
                xs: '1fr',
                lg: 'repeat(3, minmax(0, 1fr))',
              },
            }}
          >
            {contentGroups.map((group) => (
              <ContentRanking key={group.key} group={group} values={content} />
            ))}
          </Box>
        </ReportDetails>
        <ReportDetails title="By day">
          <Stack gap={2}>
            <ReportTable
              label="By day"
              columns={['Date (UTC)', 'Action', 'Unique accounts']}
              rows={daily}
            />
            {ratios.length ? (
              <ReportTable
                label="Activity ratios"
                columns={['Ratio', 'Value']}
                rows={ratios}
              />
            ) : null}
          </Stack>
        </ReportDetails>
      </Stack>
    </Stack>
  );
}

/** Shows the highest-count recorded entries and a separate unknown bucket. */
function ContentRanking({
  group,
  values,
}: {
  group: (typeof contentGroups)[number];
  values: UpdatedHomeMetricValue[];
}) {
  const [showAll, setShowAll] = useState(false);
  const entries = values.filter(
    (row) => typeof row.dimensions[group.key] === 'string'
  );
  const unknown = entries.find(
    (row) => row.dimensions[group.key] === 'unknown'
  );
  const known = entries
    .filter((row) => row.dimensions[group.key] !== 'unknown')
    .sort((left, right) => (right.value ?? -1) - (left.value ?? -1));
  const visible = showAll ? known : known.slice(0, 5);
  const more = known.length - 5;
  const rows = [...visible, ...(unknown ? [unknown] : [])].map((row) => [
    displayLabel(String(row.dimensions[group.key])),
    formatMetricValue(row),
  ]);
  return (
    <Stack gap={0.75} alignItems="flex-start">
      <Typography component="h3" variant="subtitle2">
        {group.label}
      </Typography>
      <ReportTable
        label={group.label}
        columns={[group.item, 'Detail opens']}
        rows={rows}
      />
      {more > 0 ? (
        <Button
          size="small"
          onClick={() => setShowAll(!showAll)}
          sx={{
            color: 'text.primary',
            textDecoration: 'underline',
            textUnderlineOffset: 3,
          }}
        >
          {showAll
            ? `Show fewer ${group.label.toLowerCase()}`
            : `Show ${more} more ${more === 1 ? group.singular : group.label.toLowerCase()}`}
        </Button>
      ) : null}
    </Stack>
  );
}

/** Defers rendering long tables until an operator opens their disclosure. */
function ReportDetails({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Accordion
      disableGutters
      elevation={0}
      slotProps={{ transition: { unmountOnExit: true } }}
      sx={{
        bgcolor: '#2A2A2A',
        backgroundImage: 'none',
        border: '1px solid #363636',
      }}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon sx={{ color: '#A3A3A3' }} />}
      >
        <Typography variant="subtitle2">{title}</Typography>
      </AccordionSummary>
      <AccordionDetails>{children}</AccordionDetails>
    </Accordion>
  );
}

/** A compact table of reported values with one heading per column. */
function ReportTable({
  label,
  columns,
  rows,
}: {
  label: string;
  columns: string[];
  rows: string[][];
}) {
  if (!rows.length) {
    return (
      <Typography variant="body2" sx={{ color: '#A3A3A3' }}>
        No observations in this range.
      </Typography>
    );
  }
  return (
    <Box
      sx={{
        width: '100%',
        maxHeight: 360,
        overflow: 'auto',
        border: '1px solid #363636',
        borderRadius: 2,
      }}
    >
      <Table
        size="small"
        aria-label={label}
        stickyHeader
        sx={{
          '& .MuiTableCell-root': {
            borderColor: '#363636',
            color: '#F5F5F5',
            overflowWrap: 'anywhere',
            px: { xs: 1, sm: 1.5 },
          },
          '& .MuiTableCell-head': {
            bgcolor: '#252525',
            color: '#C8C8CA',
            fontWeight: 600,
            fontSize: { xs: 12, sm: 14 },
            overflowWrap: 'normal',
          },
          '& .MuiTableRow-root:last-child > .MuiTableCell-body': {
            borderBottom: 0,
          },
        }}
      >
        <TableHead>
          <TableRow>
            {columns.map((column, index) => (
              <TableCell
                key={column}
                scope="col"
                align={index > 0 && column !== 'Action' ? 'right' : 'left'}
              >
                {column}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map(([name, ...cells], index) => (
            <TableRow key={`${name}:${index}`}>
              <TableCell component="th" scope="row">
                {name}
              </TableCell>
              {cells.map((cell, index) => (
                <TableCell
                  key={columns[index + 1]}
                  align={columns[index + 1] === 'Action' ? 'left' : 'right'}
                >
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}
