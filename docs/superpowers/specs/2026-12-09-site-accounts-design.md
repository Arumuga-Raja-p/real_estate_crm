# Site Accounts Module — Design Doc

Date: 2026-12-09
Status: Draft, awaiting approval

## Intent and Why

The business runs construction sites (building houses for clients) alongside
its real-estate sales CRM. Site progress money — labour wages, material
purchases, misc expenses, and client contract payments — is currently
tracked by hand in three Excel workbooks per site, updated weekly. This is
error-prone, hard to consolidate across sites, and invisible to anyone
except whoever holds the spreadsheet.

The goal is a CRM module where field staff can log daily site activity from
a phone, and office staff/admin get an always-current, consolidated view of
every site's money in and out — replacing the spreadsheets entirely.

## Goals

- Site supervisors and sales reps can log, from a phone, daily labour
  attendance, material purchases, and misc expenses for the sites they're
  assigned to.
- Admin and sales reps can record client contract payments and see
  profit/loss (payments received vs. money spent) per site.
- Admin gets a cross-site consolidated report; sales reps and supervisors
  don't.
- All data from the three existing Excel workbooks is imported, preserving
  history.
- Entry forms are fast on a phone (the primary real-world use case is a
  supervisor standing on site, not at a desk).

## Non-Goals

- No integration with the existing Leads/Properties/Bookings domain. Sites
  here are construction jobs, not sales inventory; they are not linked to
  any Lead, Project, Building, or Unit record.
- No automatic bank/UPI payment reconciliation — payments are recorded
  manually, as in the spreadsheets.
- No invoicing, GST, or statutory accounting output. This is an operational
  ledger, not a finance/compliance system.
- No multi-currency — INR only, matching the existing data.

## Anti-Goals

(What would make this a failure even if it technically works.)

- A supervisor who can see client payment amounts or site profit margins —
  that's the one piece of data the business explicitly wants kept from
  field staff.
- An entry form that takes as long on a phone as writing it in a notebook
  would. If supervisors find it slower than texting someone the numbers,
  they won't use it.
- An import that silently drops or misattributes historical rows. Money
  numbers from the spreadsheets must reconcile against the same totals in
  the new system.

## Constraints

- Built on the existing stack: Next.js 16 (App Router), Supabase/Postgres
  with RLS, shadcn/ui, Tailwind. No new infra.
- Existing roles are `admin` and `sales_rep` only (`profiles.role` text
  column with a CHECK constraint). A third role, `site_supervisor`, is new.
- The three source workbooks are hand-maintained and inconsistent: mixed
  date formats (`13-10-2026`, `2026-01-10 00:00:00`, `11oct - 17oct` date
  ranges), formula-like text amounts (`8*1200`), merged/blank header rows,
  and categories that differ per site (one sheet has "Head Mason" and
  "Concrete" as separate labour types where others don't). Import must be
  done by a one-off script with manual review, not a generic parser.

## Approaches Considered

**Data model: one table per category (chosen) vs. one generic "transactions"
table with a type column.** A generic table is more flexible but every
report query (weekly salary totals, per-site material spend, profit per
site) becomes a filtered aggregate over a mixed-purpose table, and the app
loses type safety on category-specific fields (e.g. labour needs a
worker-type and a day-count; material needs a supplier and quantity).
Per-category tables match how the existing schema already models
Leads/Bookings/Units, and keep each report a plain `SUM()` on a narrow
table. Chosen.

**Labour categories: fixed enum vs. per-site custom types (chosen).** The
source data shows labour categories aren't the same across sites (mason/
helper/fitter/earth-work/concrete, plus one-off "Head Mason"). A fixed enum
would need editing every time a site uses a new role. A per-site
`labour_types` table (name + daily rate, owned by a site) matches the data
and lets whoever manages a site add a type without a code change. Chosen.

**Import: generic upload tool vs. one-off migration script (chosen).**
Building a reusable bulk-importer UI is not worth it for three files that
will only ever be imported once, with inconsistent enough formatting that
a human needs to review the mapping anyway. A one-off Node script, run
against the real database once and then discarded, is the pragmatic
choice. Future day-to-day entry goes through the app's own forms, not
re-imports.

## Roles and Access (decided in conversation)

Extend `profiles.role` to a third value, `site_supervisor`. Supervisor
accounts are provisioned the same way admin/sales_rep accounts are today:
admin-only, via the existing `src/app/api/admin/employees/route.ts` flow
(temp password, no self-serve signup). That route's role validation and
the `profiles.role` CHECK constraint both need the new value added.

Access rules for the new module only:

| Role | Sites visible | Can enter Labour/Material/Expense | Can see/enter Client Payments | Cross-site consolidated report |
|---|---|---|---|---|
| `admin` | all | yes | yes | yes |
| `sales_rep` | all | yes | yes | no |
| `site_supervisor` | only assigned sites | yes (assigned sites only) | **no** | no |

A supervisor can be assigned to multiple sites (many-to-many); assignment
is managed by admin. Sales reps and admin are not restricted by assignment
— they see every site.

## Data Model

New tables (migration `010_site_accounts.sql`), all under `public`, UUID
PKs via `uuid_generate_v4()`, RLS enabled, following the existing
`is_admin()`-helper pattern:

```sql
-- A construction site/job. Independent of projects/leads.
construction_sites (
  id, name, location, client_name, status -- 'Active' | 'Completed' | 'On Hold'
  created_at, updated_at
)

-- Which supervisors can enter data for which sites. Many-to-many.
site_assignments (
  id, site_id -> construction_sites, user_id -> profiles,
  created_at
  UNIQUE(site_id, user_id)
)

-- Per-site labour categories and their current daily rate.
-- Rate changes: update the row; past attendance rows keep the rate
-- that was in effect at entry time (denormalized onto the attendance row,
-- see below), so history doesn't shift when a rate changes later.
labour_types (
  id, site_id -> construction_sites, name, -- "Mason", "Helper", "Fitter", ...
  daily_rate NUMERIC(10,2),
  is_active BOOLEAN DEFAULT TRUE,
  created_at
)

-- One row per (date, site, labour type) attendance entry.
labour_attendance (
  id, site_id, labour_type_id -> labour_types,
  work_date DATE, worker_count NUMERIC(4,1), -- supports half-day as .5
  rate_at_entry NUMERIC(10,2), -- snapshot of labour_types.daily_rate
  amount NUMERIC(12,2), -- worker_count * rate_at_entry, stored not computed
  entered_by -> profiles, notes TEXT,
  created_at, updated_at
  UNIQUE(site_id, labour_type_id, work_date)
)

-- Material purchases.
material_purchases (
  id, site_id, purchase_date DATE, item TEXT, quantity TEXT,
  -- quantity stays free-text ("30.9 Mt", "3000 bricks", "2 Unit") —
  -- the source data mixes units per item and standardizing them isn't
  -- needed for any report asked for; amount is what's aggregated.
  supplier TEXT, amount NUMERIC(12,2),
  entered_by -> profiles, notes TEXT,
  created_at, updated_at
)

-- Misc day-to-day site expenses (tea, petrol, tools, EB bill, etc).
site_expenses (
  id, site_id, expense_date DATE, particular TEXT, amount NUMERIC(12,2),
  entered_by -> profiles, notes TEXT,
  created_at, updated_at
)

-- Client-side money: amounts the client has paid in, full stop. No
-- separate "contract value" concept — confirmed in conversation, this
-- is plain money-in tracking, not a contract-value ledger.
client_payments (
  id, site_id, payment_date DATE,
  particular TEXT, amount NUMERIC(12,2), -- money received from client
  entered_by -> profiles, notes TEXT,
  created_at, updated_at
)
```

Site-level summary (confirmed in conversation): for a site and a date
range,
`profit_loss = SUM(client_payments.amount) - (SUM(labour_attendance.amount) + SUM(material_purchases.amount) + SUM(site_expenses.amount))`.
This is a computed view/query, not a stored column — it must always
reflect the underlying rows, never a snapshot that can drift.

**My call — edit/delete access.** The anti-goal is "no silently dropped
or misattributed history." So: `UPDATE` on any entry row is allowed for
`admin` or the row's own `entered_by` only (not any sales_rep editing
another's entry) — add `entered_by = auth.uid() OR public.is_admin()` to
each table's update policy, tightening the "all rows" language earlier
in this doc. `DELETE` is admin-only on every table, and should be used
for mistakes (wrong site/duplicate), not for corrections — a correction
is a new row, not an edit, when the original amount actually happened
and only the record of it was wrong in a way worth preserving.

**My call — same-day re-entry on `labour_attendance`.** Given the
`UNIQUE(site_id, labour_type_id, work_date)` constraint and that fast
phone entry is a stated goal: the Attendance tab's "+Add" form loads any
existing row for today's date/labour-type into the form (pre-filled,
editable) instead of always inserting blank — so a second entry for the
same type/day naturally becomes an edit, not a constraint-violation error.

**My call — import reconciliation mismatches.** The import script halts
on any sheet whose computed sum doesn't match that sheet's own "Total"
row, prints the mismatching rows for manual inspection, and does not
insert that sheet's rows until the mapping is fixed or the mismatch is
understood (e.g. a source typo) and explicitly overridden by whoever runs
the script. No partial/silent import of a reconciled-wrong sheet.

RLS: `construction_sites`, `labour_types` readable by all authenticated
(so supervisors see names/rates for their own sites); write restricted to
admin for site/labour-type management. `labour_attendance`,
`material_purchases`, `site_expenses`: select/insert allowed for admin and
sales_rep (all rows) and for site_supervisor only where `site_id` is in
their `site_assignments`; update/delete follow the "My call — edit/delete
access" rule above (owner-or-admin) layered on top of that same site
scoping. `client_payments`: select/insert/update/delete restricted to
admin and sales_rep only — `site_supervisor` has no policy granting
access, so it's invisible to them by default-deny.

## UI

New top-level nav item, **Accounts** (visible to all three roles, but a
supervisor's "Accounts" only ever shows their assigned sites).

- **Sites overview** (`/accounts`): a card per visible site — name, total
  spent, total received, balance — tap through to detail. Admin sees a
  "View Overall Report" link here too.
- **Site detail** (`/accounts/[siteId]`): tabs — Attendance, Material,
  Expenses, Payments (Payments tab absent for supervisors). Each tab is a
  running list with a prominent "+ Add" action and a running total.
  Attendance tab entry is optimized for phone use: one row per labour
  type for the day, numeric steppers, rate shown but not editable inline.
- **Overall Reports** (`/accounts/reports`, admin-only): cross-site totals,
  a per-site profit/loss table, and a trend chart (built per the `dataviz`
  skill's guidance when that phase is reached).
- Site/labour-type management (create a site, add a labour type, assign a
  supervisor) lives under admin-only settings on the site detail page.

## Import

A one-off Node script (not part of the shipped app) reads the three
workbooks with the same library already used for inspection (`openpyxl`
isn't available in the app's JS runtime — use `xlsx`/`exceljs` in a
throwaway script), maps each sheet's rows to the tables above per-site,
normalizes the mixed date formats and date-range strings (a range like
"11oct - 17oct" imports as a single row dated the range's end date, with
the range kept in `notes`), and inserts via the Supabase service role.
Run once against the real database, output a per-table row count and a
reconciliation total (does the imported sum match each sheet's own
"Total" row?) for manual sign-off before being deleted.

## What's Left to the Builder

- Exact Tailwind/shadcn component choices for the entry forms.
- Whether `labour_attendance.amount` is recalculated via a DB trigger when
  `labour_types.daily_rate` changes for *future* entries, or always set at
  insert time in application code — either is fine as long as past rows
  are never silently changed.
- The precise wording/status values beyond what's specified (e.g. exact
  `construction_sites.status` options) if more are needed than Active/
  Completed/On Hold.
