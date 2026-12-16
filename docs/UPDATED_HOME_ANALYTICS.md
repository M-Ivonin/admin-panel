# Home Analytics retention

`/dashboard/updated-home-analytics` displays retention as collapsed accordions,
one per core action. The title uses the action's readable name, such as
“Prediction Card opened”, instead of repeating the retention metric name.

Each header shows D1, D7 and D30 separately. These are unweighted arithmetic
means of the backend cohort percentages for that action and return day in the
selected range. Zero participates in the mean; N/A does not. A day without
numeric observations remains N/A. Days and actions are never averaged together.
This is an average across cohorts, not a pooled user retention rate.

Expanding an action shows the original backend breakdown by cohort date and
return day, sorted by those dimensions. Values and units are preserved. API
responses and JSON exports remain unchanged.

## Summary KPIs and Overview links

The six summary cards live only on admin Overview, using
`lib/home-analytics-summary.ts` for headlines and seven daily chart points: Full Access purchase conversion, Free Pick
activation, Paid Top Picks activation, Collections purchase conversion, AI Chat
unlock conversion, and Pass-to-subscription conversion. Desktop Overview uses
three compact charts per row, two rows; tablet uses two columns and mobile one.
Compact cards reduce padding, title spacing and chart height while retaining
seven dates, percentage ticks, cohort counts and report links.
Home Analytics starts with the detailed Home section and has no duplicate Overview
summary or Overview section link. Home load success remains in Home quality.

Funnel summaries divide final-stage users by the first-stage cohort, independently
of previous-stage percentages. Every detailed funnel now shows that overall rate
and its numerator/denominator above the stage breakdown, explicitly identifying
stage rates as previous-stage rates. Known zero final users with a nonempty first
cohort yield 0% even if the preceding stage is empty. Unknown final counts and
empty first cohorts remain N/A. Pass conversion pools backend converted/expired
pass counts across product/country groups, not an arithmetic mean of percentages
or a claim of distinct users. Its link targets the existing Passes section.

Home Analytics defaults to the latest seven UTC dates, including today.
Overview keeps its current-day selection and uses that day plus the preceding six
UTC dates for Home Analytics headlines. Overview report links carry exact UTC
`from` and `to` timestamps, preserving the partial-day cutoff on first load and on
Refresh when the visible dates have not changed. Changing dates applies complete
UTC days. The report displays its exact cutoff; exports retain the loaded range.
Historical Overview dates should be opened through the metric/report link so the
same date and cutoff are used. Chart points are daily rates, not a seven-day
headline aggregate. Valid ranges are limited to 90 days.

Overview uses `view=overview` for the six headline metrics over the weekly
range and `view=overview-trend` for the five funnel metrics on each daily
chart point. Each day can fail independently, leaving a gap for that date.
The detailed report uses the default full response.

## Statistical display rules

Verification latency P50, P95 and the primary value are displayed in seconds;
percentile column headers explicitly use `(s)`. Backend values and exports remain
in their original milliseconds.

An empty or unavailable funnel cohort has no full 100% baseline bar. Known stage
counts, including zero, stay visible independently of whether a previous-stage
percentage can be calculated. N/A percentages are not fabricated as zero.

The exit-without-interaction explanation describes distinct Home users with a
terminal checkpoint, matching the backend cohort rather than calling them visits.
Active Home Time discloses that up to 15 seconds of terminal activity may be lost.

Default-range verification (2026-10-19): focused range/dashboard/summary tests
passed (43 tests), as did lint (three existing unrelated warnings), production
build and typecheck. A fresh local production build at desktop 1440×1000 showed
October 13–19 on direct navigation and requested the same seven inclusive UTC
dates. Opening an explicit October 10 link preserved both dates and the exact
14:30:12.345 UTC cutoff. Browser proof used a synthetic localhost auth cookie
and an intercepted analytics response; it verifies local behavior, not PROD.
The rendered date controls matched the requested range and existing UI styling,
with no clipping or overlap in the affected area.

## Live Predictions

The Live Predictions section renders backend dashboard 14 and is included in the
existing date filters and JSON export. It shows daily activity, sources, locked
and unlocked detail opens, available content context, and the verified checkout
funnel. The Home conversion percentages use instrumented Home visits. Historical
events with incomplete navigation still appear in activity totals.

The activity table pairs recorded events with distinct accounts for each action.
Opening sources, viewed content and daily activity are collapsed by default.
Viewed content shows five ranked entries per group plus any unknown bucket.
Additional returned entries can be revealed within the group. The full report
response remains available in the JSON export.


## App retention

The Retention section links to Analytics → Retention and passes the selected
UTC dates as first-open dates. The app-wide report uses first-open platform
and country. Tracked returns can come from either platform. Switch between calendar months
and Monday–Sunday weeks. The cohort table shows up to 12 rows and 12
calendar columns at once. Use the cohort arrows to see earlier first opens,
and the activity arrows to see later returns for those same cohorts. Bold
diagonal counts are new users. The cells after the diagonal show the return
count and rate. Cell details spell out the return period, including the next
calendar week (W1) and next calendar month (M1), and show its formula.
The data coverage section shows the latest fully covered day and known gaps
in the selected acquisition and follow-up periods for the tracked report.
The panel omits that summary when the table includes historical cohorts.

Weekly opens by default. Monthly and Weekly combine the tracked and historical
calendar in one view. Keep each tracked cohort with confirmed or partial
acquisition coverage. Where tracked acquisition coverage is unavailable, use
the historical cohort with its own follow-ups. Monthly marks incomplete
calendar periods and exact-day chart points as Partial. Counts and rates use
the covered dates. Both charts and the CSV use the same displayed cohorts.

The primary cards show returns within 7 and 30 days. Each user contributes
once per window from D1 through DN. The card totals sum returned users and
cohort sizes over dates with a fully elapsed window and complete coverage.
The formula beside each card title explains how it is calculated.

Daily returns summarizes confirmed exact D1, D7, and D30 across the selected dates.
The archive fills missing acquisitions and returns for each covered date
together. Current tracked cohorts with coverage take precedence.
The date breakdown is always visible under Daily returns. Use the Metric selector
to inspect first-open cohorts for exact days D1, D7, D14, D30,
D60, D90, D180 and D365, returns within 7 or 30 days, and seven-day windows
from D1–D7 through D78–D84. Each mature cohort shows its return count, cohort
size and percentage. The list shows the latest mature cohorts first, followed
by dates with a status such as Pending, Unavailable or No cohort. The selected
metric shows its formula above the table. D0 is the first-open date. Exact D1
and a D1-only window give the same rate.

Export CSV includes the calendar cells for the selected grouping, the daily
breakdowns for the applied filters, and the displayed card totals. Each row
identifies its type, metric, full name, and formula. Pending and unavailable
daily rows leave return counts and rates empty.
