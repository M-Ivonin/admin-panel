import { adminAuthFetch } from '@/modules/http/admin-auth-client';

export type RetentionSource = 'sirbro' | 'firebase';

export interface RetentionFilters {
  source?: RetentionSource;
  from: string;
  to: string;
  platform: 'all' | 'android' | 'ios';
  country: string;
  granularity: 'monthly' | 'weekly';
}

export type RetentionStatus = 'Observed' | 'Partial' | 'Unavailable' | 'Pending' | 'No cohort';
export type Period = { from: string; to: string };

export interface RetentionCell {
  firstOpenPeriod: Period;
  activityPeriod: Period;
  offset: number;
  retained: number | null;
  denominator: number | null;
  rate: number | null;
  status: RetentionStatus;
  acquisitionCovered?: true;
  timeZone?: 'UTC+03:00';
}

export interface RetentionMetric {
  key: string;
  retained: number;
  denominator: number;
  rate: number | null;
  latest: Period | null;
  status: RetentionStatus;
}

export interface RetentionCohort {
  period: Period;
  cells: RetentionCell[];
  d7: RetentionCell | null;
  d30: RetentionCell | null;
}

interface Coverage {
  earliest: string | null;
  gaps: Period[];
}

export interface RetentionReport {
  source?: RetentionSource;
  firebaseHistory?: (Period & { daily?: boolean; relative?: boolean; monthly?: boolean }) | null;
  filters: RetentionFilters;
  timezone: 'UTC' | 'UTC+03:00';
  snapshot: {
    refreshedAt: string | null;
    completeThrough: string | null;
    coverage: { platform: 'android' | 'ios'; acquisition: Coverage; activity: Coverage }[];
  };
  cohorts: RetentionCohort[];
  headlines: RetentionMetric[];
  breakdown: (RetentionMetric & { cells: RetentionCell[] })[];
}

export async function getRetentionReport(filters: RetentionFilters, signal: AbortSignal): Promise<RetentionReport> {
  const { source, ...requiredFilters } = filters;
  const params = new URLSearchParams(requiredFilters);
  if (source) params.set('source', source);
  const result = await adminAuthFetch({ path: `/retention/admin/report?${params}`, signal });
  if (!result.ok) throw new Error(result.status === 403 ? 'Admin access required.' : 'Could not load retention.');
  const report: RetentionReport = await result.json();
  if (source === 'firebase' && report.source !== 'firebase') throw new Error('Firebase history is unavailable.');
  return report;
}
