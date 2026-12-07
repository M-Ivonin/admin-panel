# Personalization

Personalization composes the existing Users, saved portrait/decision and outcome reads. The sidebar contains one entry pointing to `/dashboard/users`; the global horizontal tabs are Users, Results and Settings.

## Routes and state

- Users is only the directory. Its table, search, filters, compact columns, right-aligned icon actions and pagination are preserved from commit `7a473f6b`. The navigation mockup is not a table redesign instruction.
- `/dashboard/users/:userId/portrait` is the canonical portrait. `view=decisions` selects that account's saved history in the same host. Its account-local tabs are Portrait and Saved decisions; neither is labelled Users. Switching tabs preserves the loaded portrait and selected period. The first portrait read starts when its tab is active. The route keys the host by canonical account so account changes reset its local state.
- `/dashboard/user-experiments` renders Results. `/dashboard/personalization/settings` renders Settings. Neither global screen nor the directory has a Saved decisions tab; history belongs to the selected account.
- `PersonalizationLayout` owns global navigation. `UserPortraitLayout` is a separate account detail shell: shared AdminPageHeader with one Back to Users before User portrait, then account breadcrumb, name/email/ID and account-local tabs. Global tabs are absent from this detail view. Identity uses the existing `GET /user/:id`, with canonical ID fallback and retry on failure; identity failures do not block portrait/history reads. The root Users list has no self-link back.

Portrait overview cards display the existing saved projection. Historical snapshot/version/cutoff, source coverage and captured product access remain distinct. Unknown values stay unknown. Detailed activity, Store evidence, source quality and timeline content remain available below the overview. On narrow screens, snapshot/source explanations use disclosures and the product-access summary precedes daily activity.

Timeline pagination requests events for the displayed snapshot version and keeps
the portrait visible while loading. If that version changes, Refresh view reads
the new portrait and starts at the first event page.

The Live Predictions block shows recorded activity by action and distinct
verified matches for the selected period. The timeline uses the same event
names as App Events. Firebase copies do not contribute to those views.

Saved decisions reads the latest 20 evaluations for that account independently of
portrait readiness, loading or read failure. Its own API determines empty,
restricted and error states. The Personalization history report uses a compact
table grouped by Kyiv calendar day, with search over the loaded decisions and an
outcome filter. Selecting a row opens its reason, exact suggested message (when
present) and recorded sending outcomes in a right-hand panel; narrow screens use
a dismissible drawer. The existing Saved decisions tab and account route remain.
The account ID is omitted in this view when identity loaded successfully; a
failed identity read keeps the canonical ID and retry control.

The visible outlined Download all decisions (JSON) button exports every retained
decision through the existing account export endpoint, independently of table
search and filters. The downloaded file uses the versioned
`personalization-analysis` format with `schemaVersion: 1`, retaining decision,
context, eligibility, AI and actual delivery facts while omitting internal
execution payloads and duplicate candidate messages. Technical diagnostics, model
badges, snapshot context and frozen replay controls are absent from this report;
original evidence remains on the server. The [download projection](../lib/personalization-decision-export.ts) preserves distinct unknown and empty delivery states. It stores repeated interest profiles once and links each decision to its saved profile. A reason summary never invents a specific contact restriction.
Delivery information comes only from the existing decision response: absent
information, an empty record list, queued, provider-accepted, sent, delivered,
shown and opened outcomes retain their distinct meanings. A suggested channel
does not establish a send; sending does not establish delivery or reading.

## Access and side effects

The owner explicitly removed the additional Revenue Ledger password from Personalization Results. The results route retains `ProtectedRoute`; backend JWT/admin-allowlist enforcement and the admin HTTP client are unchanged. The separate Revenue Ledger route still uses `RevenueLedgerAccessGate`. No shared gate semantics, role, consent or financial calculation changed.

Opening, refreshing or navigating the section does not run an importer/model, enroll an account, execute a Delivery, change preferences, charge or grant access. Existing user actions outside these read surfaces retain their original owners.

## Design and verification

The [archived center plan](archive/2026-10-29-personalization-center/PLAN.md) and [navigation v2 design](archive/2026-10-29-personalization-navigation-v2/README.md) record the decisions behind the current routes.

Relevant tests are `personalization-navigation`, `personalization-results`, `users-page`, `use-user-portrait`, `portrait-decision-history` and `portrait-storefront-evidence`, plus the existing admin navigation/auth/Revenue Ledger suites. Use the repository validation commands and applicable route smoke profiles, then fresh desktop/narrow browser captures. UI fixtures prove the rendered application and interactions; they do not establish live backend authorization or delivery success.

## Current results

Results reads `GET /app-events/admin/engagement/personalization/results?days=7`
with the existing admin authentication. Periods are 1, 7 (default), and 30 rolling
days. The page displays permanent SirBro decisions and their real personalized
deliveries; historical experiments are not listed or requested. Their stored
records and backend experiment endpoints remain intact.

Manual refresh and a 60-second client timer reread the report. The timer requests
data only while the document is visible and is removed when leaving the page;
there is no new cron, AI call, enrollment, or send. A failed refresh retains the
last successful values with an explicit stale-data warning. Changing period
clears the previous report and cancels its pending request.

**Download JSON** saves the loaded Results period with UTC bounds, account and
message totals, daily activity, selections, and available scenario and delivery
diagnostics. The versioned export excludes individual account records and
purchase amounts. Scenario and channel breakdowns cover the selected period,
while the daily activity series contains overall UTC calendar-day totals for
**Last 7 days** only.

The default view has four account cards, one Messages strip and closed
disclosures for account details, selections, delivery, outcomes and metric definitions. Card values are unique contacted, opened, useful-action
and purchasing accounts. Repeated messages/events/purchases from one account do
not increase a card. Message totals remain separate and count delivery records.
Not sent counts failed/skipped messages without acceptance/display; pending work
remains visible in diagnostics. Provider acceptance is not device delivery.

Admission and delivery ranks scenarios by sends and confirmed in-app displays.
Each table column has a definition on hover or keyboard focus. Considered counts
candidate options across evaluations, including multiple options for the same
account. Chosen counts final selections. Admission block counts track changes
to a blocked eligibility status before evaluation. Quiet hours are omitted from
the on-screen admission diagnostics and retained in Download JSON. Scenario
titles come from the catalog even when a candidate was never chosen.

Selected actions shows how many saved decisions chose each message scenario
and channel, including a No contact row for decisions to stay silent. Each
decision contributes once even if it has multiple delivery attempts or no
delivery. Historical rows can show an unknown scenario or channel.

The heading identifies unique accounts, with a visible note that the cards are
independent counts and actions/purchases after contact do not require a recorded
message opening. The Messages strip identifies individual messages and explains
that one account can receive several messages and opening overlaps with delivery.
Detailed definitions, financial amounts and technical counters remain behind
keyboard/touch-operable information buttons or disclosures.

Daily activity appears for **Last 7 days**, between the account cards and
Messages. The two plots share seven UTC dates and use separate scales for
contact/message volumes and openings. Select a date to read all four values;
today is marked as in progress. Push openings count recorded notification taps.
Daily account counts deduplicate within each date, so the same account can
appear on multiple days. The report cards use the selected rolling period.

Accounts shows the latest 100 evaluated accounts. Each row distinguishes completed
evaluations, actual AI calls, messages selected by server rules and accepted or
shown messages. Select a decision count to inspect up to ten recent evaluations
and their model evidence, selection reason and linked delivery status. Older
responses without call or rule counts display a dash.

General news outcomes compares eligible accounts with and without a recorded
general news contact, over 24 complete hours from the decision. Groups share the
decision day, access level, language and eligible channels. The table counts
accounts with useful activity or an explicit news push opt-out from either group.
A missing comparison or unavailable preference history is shown explicitly.
These observational counts also appear in the aggregate JSON download.

## Personalized contact frequency

The Settings tab at `/dashboard/personalization/settings` reads and explicitly saves
`/app-events/admin/engagement/personalization-settings` through the shared authenticated
admin client. It uses the existing JWT and admin allowlist, without an extra password.
The backend migration initializes the persisted interval to **6 hours**. Whole hours
from 1 to 168 are supported (the existing contact budget has a seven-day lookback).
Revision checking rejects an outdated save; Reload reads the current server value.
Read failures never display an invented effective default.

The interval replaces the former daily/weekly frequency limits **only for
`portrait_decision` contacts**, across push, email and in-app channels. The account
transaction checks persisted contact reservations before admitting a new contact;
preselection applies the same rule. Accepted, ambiguous, submitting and unexpired
reserved contacts consume the interval; cancelled/rejected/expired work does not.
The exact interval boundary permits the next contact. Settings affect new admission,
not an already reserved contact. Consent, access checks, semantic/session deduplication,
dismissal suppression and quiet windows remain in place.

Product/service Campaign definitions, their `frequencyCapHours`, and their existing
shared account budget rules are unchanged. Their contacts are not counted as
personalized messages for this setting. The separately approved, validated single-account
technical pilot can retain its existing `frequencyLimitsDisabled` exemption.

## AI usage limits

The same Settings form and revision-protected API manage `aiCallsPerUser24h`
(default **4**, rolling 24 hours) and `aiCallsPerDay` (default **200**, all users,
UTC calendar day). Both accept whole call counts from 1 to 1,000,000. The backend
reads these persisted limits during atomic model admission, so saves apply to new
evaluations without a restart. An interval-only save preserves both AI quotas.
Migration `1793188810000` must precede the updated backend and UI.

These quotas govern AI attempts, independently of the six-hour contact interval.
Failed/timed-out attempts count; quota-denied decisions do not. Exhaustion selects
the existing rule baseline or no action and never bypasses communication guards.
Changing settings does not enable a stopped pilot or reset its usage history.

## Scenario switches

Settings exposes AI personalization controls in two searchable groups,
Behavioral events and AI messages. Every row has an independent switch and
explicit When/React text. Search covers condition and reaction; hidden edits remain
in the draft until Save changes. Saves retain frequency, AI quotas and optimistic
revision protection, with explicit Reload on error.

Behavioral switches govern optional evidence for selecting existing relevant
messages. An event never requires a message. Disabling a signal leaves recorded
portraits, analytics, ownership, pending purchases, consent and already-read News
protections intact. Message switches restrict eligible templates. Unsent decisions
that depend on a disabled signal or message are blocked before delivery.

Each AI message also has a weight. By default all scenarios have an equal
share of 100%. Editing one share redistributes the rest proportionally.
**Reset to equal** restores the defaults in the draft. **Save changes** applies
the draft using the current settings revision. A disabled scenario retains its
share for when it is enabled again.

SirBro uses the weights when two or more eligible message scenarios are equally
useful. For example, if the only finalists have weights of 40% and 20%, their
chances are about 67% and 33%. An eligible message with a clear advantage can
still be selected regardless of its weight.

The switches reuse the existing disabled-ID array and apply to personalization.

## Recipient priority

**Prioritize accounts that open push notifications** is on by default. Save
changes to apply it to the next SirBro evaluation batch. When equally urgent
accounts compete for places, up to one in five remaining places can go to
recent openers with an available push channel. A batch of 20 equally urgent
accounts keeps 16 places in ordinary queue order. The backend chooses the
message and channel separately and applies its usual contact checks.
