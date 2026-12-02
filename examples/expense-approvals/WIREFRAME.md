# Ledgerline · Expense approvals

> LoFi prototype built with /sketch. This file is the agent's memory for the prototype.

## Brief
"An expense approval tool for small finance teams."

## Assumptions
- Employees submit expenses one by one (no "reports" grouping in v1).
- One approval step: any approver can approve anyone else's expense. No routing to a specific manager in v1.
- Policy thresholds live in `settings` (seed data), so they can change per company.
- Plans: Free, Pro, Enterprise. An expired trial makes everything read-only.

## Screens
| File | Purpose | Key components |
|------|---------|----------------|
| screens/index.html | Dashboard: stats, weekly spend, categories, recent activity; first-run checklist for empty accounts | wf-stat, wf-chart, wf-list, wf-checklist, wf-empty |
| screens/expenses.html | My expenses (company expenses for admins, read-only for viewers); new-expense modal | wf-tabs, wf-table, wf-pagination, wf-modal, wf-combobox, wf-upload |
| screens/expense.html | Expense detail: alerts, facts, receipt, history; submit, delete, approve, reject | wf-page-header, wf-alert, dl, wf-timeline, wf-modal |
| screens/approvals.html | Approval queue for managers: tabs, select, bulk approve or reject | wf-table selectable, wf-tabs, wf-modal |
| screens/team.html | Team admin: search, filter by role, invite, change role, remove | wf-search, wf-segmented, wf-menu, wf-tags, wf.confirm |
| screens/billing.html | Plans, payment method, invoices; upgrade gate for an expired trial | wf-gate, wf-card, wf-list |
| screens/app.js | Shared: permissions (`can`), read-only guard with tooltips, nav counts, trial banner | — |

## Rules
- **R-1** Lodging over `settings.policyLimit` (€150) is flagged "Over policy" to the submitter and the approver. It is not blocked. Shown on expenses.html, expense.html, approvals.html.
- **R-2** An expense over `settings.receiptLimit` (€25) without a receipt is flagged "No receipt". It is not blocked. Shown on expense.html, approvals.html.
- **R-3** Nobody approves their own expense, even with the `approve` permission. Shown on expense.html.
- **R-4** Rejecting needs a reason, and the submitter sees it on the expense. Shown on expense.html, approvals.html.
- **R-5** When a trial has ended (`plan: trial_expired`), everything is read-only until a plan is chosen. Every change control is disabled with the reason.
- **R-6** The submitter gets an email when an expense is approved or rejected (no screen).

## Flows
- **F-1** Submit an expense: My expenses (expenses.html) → New expense → fill merchant and amount → Save draft or Submit for approval → the expense shows Pending (expense.html).
- **F-2** Approve or reject: Approvals (approvals.html) → filter by Over policy or Missing receipt → select → Approve, or Reject with a reason (R-4). One at a time from expense.html.
- **F-3** Fix a rejected expense: expense.html shows the reason → Fix & resubmit → Pending again.
- **F-4** Upgrade after the trial: the read-only banner (R-5) → Billing (billing.html) → choose a plan.

## Permissions
Columns are the `Role` flag of the seeded users; rows with a `key` must match their `permissions`.

| Action | Submitter | Approver | Admin | Owner | Viewer |
|---|---|---|---|---|---|
| `submit` Add and submit own expenses | ✓ | ✓ | ✓ | ✓ | – |
| `approve` Approve or reject others' expenses | – | ✓ | ✓ | ✓ | – |
| `admin` Manage team and billing | – | – | ✓ | ✓ | – |
| `view` See company expenses read-only | – | – | – | – | ✓ |
| Approve own expense (R-3) | – | – | – | – | – |

## Decisions
- **D-1** Policy breaches are flagged, not blocked (R-1, R-2): small teams prefer a nudge to a hard stop.
- **D-2** No manager routing in v1: any approver can approve, which keeps the data model flat.

## Data model
Defined in `seed/schema.json` (checked by `wf lint`).
- `expenses`: id, merchant, category, amount, date, status (draft · pending · approved · rejected), by, byId → team, receipt, reason?, note?. "Over policy" is computed from `settings`, not stored.
- `team`: id, name, role (Submitter · Approver · Admin · Owner · Viewer), email
- `settings` (value): plan, policyLimit, receiptLimit, currency, company, integrations?, trialEnded?

## Seeded users
| id | Who | Why |
|---|---|---|
| empty | Elif Novak, just joined | Every empty state, first-run checklist |
| submitter | Sam Okafor, employee | Drafts, a rejected expense, missing receipts |
| approver | Alex Reyes, manager | Nine to approve, two over policy: bulk approve and reject |
| power | Priya Walsh, finance admin | 96 expenses, 19 people, every permission: pagination, admin |
| trial-expired | Tomás Meyer, owner | Read-only banner, disabled actions, upgrade path |
| viewer | Rosa Vidal, external accountant | Permission edge case: everything view-only, with reasons |

## Open questions
- **Q-1** Should approvers be able to edit an amount before approving?
- **Q-2** Multi-step approvals (manager, then finance) for large amounts?

## Changelog
- v1: six screens, six seeded users.
- v2: spec register (rules, flows, permissions, decisions) and seed/schema.json; policy thresholds moved to settings.
