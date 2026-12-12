# Site Accounts Module — Complete Overview

> Understanding doc for the "Site Accounts" feature: construction-site expense/income tracking (labour attendance, material purchases, site expenses, client payments) bolted onto the existing Real Estate CRM.

## 1. What this module does

Each construction site gets its own ledger of 4 kinds of money-moving events:

| Record type | What it tracks | Who can see it |
|---|---|---|
| **Labour Attendance** | Daily worker count per labour type (mason, helper, etc.), with the day's rate snapshotted at entry time | Everyone with site access |
| **Material Purchases** | Cement, sand, steel, etc. — item, quantity, supplier, amount | Everyone with site access |
| **Site Expenses** | Misc day-to-day costs (meals, transport, tools) | Everyone with site access |
| **Client Payments** | Money received from the client for that site | **Admin and Sales Rep only** — `site_supervisor` never sees this, at the database level, not just hidden in the UI |

The app computes `profitLoss = totalReceived − (attendance + material + expenses)` per site, and a cross-site rollup on the Reports page (admin only).

## 2. Why Payments are locked away from Site Supervisors

This was the central security requirement of the whole module: a site supervisor manages day-to-day site work but must never see how much money the client paid, or the site's profit margin — that's sales/ownership information. It's enforced **twice**, independently:

1. **Database (RLS):** `client_payments` table's `SELECT` policy only allows `is_admin()` or `is_sales_rep()` — a supervisor's query returns zero rows no matter what the UI does.
2. **UI:** the Payments tab and its trigger button don't render at all for a supervisor (`{showPayments && (...)}` — removed from the page, not CSS-hidden), and `SiteCard.tsx` never prints `totalReceived`/`profitLoss` figures to a supervisor's site list.

```mermaid
flowchart TB
    U[User opens a site] --> R{What's their role?}
    R -->|admin / sales_rep| Full[Sees all 4 tabs:<br/>Attendance, Material, Expenses, Payments]
    R -->|site_supervisor| Partial[Sees only 3 tabs:<br/>Attendance, Material, Expenses]
    Full --> DB1[(client_payments<br/>RLS: admin OR sales_rep)]
    Partial -.->|Payments tab never rendered| DB1
    DB1 -.->|even if a supervisor somehow<br/>queried this table directly| Deny[RLS returns 0 rows]
```

## 3. Database schema

Two migrations, both additive (no changes to pre-existing tables):

- `supabase/migrations/010_site_supervisor_role.sql` — adds the `site_supervisor` role to `profiles.role`, plus a `profiles.role` self-escalation guard (a user cannot promote themselves to admin).
- `supabase/migrations/011_site_accounts.sql` — all 6 new tables, their indexes, and every RLS policy.

```mermaid
erDiagram
    construction_sites {
        uuid id PK
        text name
        text location
        text client_name
        text status "Active | Completed | On Hold"
    }
    site_assignments {
        uuid id PK
        uuid site_id FK
        uuid user_id FK "which supervisor is assigned here"
    }
    labour_types {
        uuid id PK
        uuid site_id FK
        text name "mason, helper, head mason, fitter..."
        numeric daily_rate "standing rate, editable by admin"
    }
    labour_attendance {
        uuid id PK
        uuid site_id FK
        uuid labour_type_id FK
        date work_date
        numeric worker_count
        numeric rate_at_entry "SNAPSHOT — never changes retroactively"
        numeric amount "worker_count x rate_at_entry"
        uuid entered_by FK
    }
    material_purchases {
        uuid id PK
        uuid site_id FK
        date purchase_date
        text item
        text quantity
        text supplier
        numeric amount
        uuid entered_by FK
    }
    site_expenses {
        uuid id PK
        uuid site_id FK
        date expense_date
        text particular
        numeric amount
        uuid entered_by FK
    }
    client_payments {
        uuid id PK
        uuid site_id FK
        date payment_date
        text particular
        numeric amount
        uuid entered_by FK
    }

    construction_sites ||--o{ site_assignments : "assigns supervisors"
    construction_sites ||--o{ labour_types : "defines per-site rates"
    construction_sites ||--o{ labour_attendance : "has daily records"
    construction_sites ||--o{ material_purchases : "has purchases"
    construction_sites ||--o{ site_expenses : "has expenses"
    construction_sites ||--o{ client_payments : "has payments"
    labour_types ||--o{ labour_attendance : "typed by"
```

### The rate-snapshot rule (`rate_at_entry`)

`labour_types.daily_rate` is the *current* standing rate — admin can change it any time. But every `labour_attendance` row freezes the rate that was in effect **on the day it was entered**, into `rate_at_entry`. This means:

- Editing today's `daily_rate` never silently changes the cost of attendance already logged for past days.
- When editing an *existing* attendance row (same site + labour type + date), the app re-reads the row first and **keeps** its original `rate_at_entry` and `entered_by` — it only snapshots a fresh rate when it's a genuinely new row. (This was a real bug found and fixed during the final review: the first version always re-read the *current* rate even on edits of old rows.)

## 4. Access control summary (RLS)

| Table | SELECT | INSERT / UPDATE | DELETE |
|---|---|---|---|
| `construction_sites` | assigned supervisor, sales_rep, admin | admin only (status etc.) | admin only |
| `labour_types` | same as sites | admin only | admin only |
| `labour_attendance` | assigned supervisor, sales_rep, admin | the person who entered it (if sales_rep or assigned to that site), OR admin | **admin only** |
| `material_purchases` | same | same | **admin only** |
| `site_expenses` | same | same | **admin only** |
| `client_payments` | **admin / sales_rep only** (never supervisor) | admin / sales_rep who entered it | **admin only** |

Every `UPDATE` policy requires both `USING` and `WITH CHECK` — `entered_by = auth.uid() AND (is_sales_rep() OR is_assigned_to_site(site_id))`, OR `is_admin()`.

```mermaid
flowchart LR
    subgraph Helpers [SECURITY DEFINER helper functions]
        A[is_admin]
        B[is_sales_rep]
        C["is_assigned_to_site(site_id)"]
    end
    A & B & C --> Policies[Every RLS policy on\nthe 6 new tables]
    Policies --> T1[construction_sites]
    Policies --> T2[labour_attendance]
    Policies --> T3[material_purchases]
    Policies --> T4[site_expenses]
    Policies --> T5[client_payments]
```

## 5. Application layer — files and what they do

```mermaid
flowchart TB
    subgraph Pages
        P1["/accounts\n(page.tsx)\nsite list, create site"]
        P2["/accounts/reports\n(reports/page.tsx)\nadmin-only cross-site totals"]
        P3["/accounts/[siteId]\n([siteId]/page.tsx)\nsite detail shell + tabs"]
    end
    subgraph Components
        C1[SiteCard.tsx]
        C2[CreateSiteDialog.tsx]
        C3[SiteAssignmentManager.tsx]
        C4[LabourTypeManager.tsx]
        C5[AttendanceTab.tsx]
        C6[MaterialTab.tsx]
        C7[ExpensesTab.tsx]
        C8[PaymentsTab.tsx]
    end
    subgraph Logic
        S[site-accounts-service.ts\nall Supabase calls]
        Calc[site-accounts-calc.ts\ndate parsing, totals math]
        Types[types/site-accounts.ts]
    end

    P1 --> C1
    P1 --> C2
    P2 --> S
    P3 --> C3
    P3 --> C4
    P3 --> C5
    P3 --> C6
    P3 --> C7
    P3 --> C8
    C5 & C6 & C7 & C8 --> S
    S --> Types
    C5 --> Calc
```

| File | Responsibility |
|---|---|
| `src/app/accounts/page.tsx` | List of sites (filtered by role/assignment), create-site entry point |
| `src/app/accounts/reports/page.tsx` | Admin-only: every site's totals side by side |
| `src/app/accounts/[siteId]/page.tsx` | One site's detail shell — tabs, the `showPayments` gate, the assigned-supervisor access check |
| `src/components/accounts/SiteCard.tsx` | One site's summary tile on the list page (never prints payment figures to a supervisor) |
| `src/components/accounts/CreateSiteDialog.tsx` | Admin: create a new site |
| `src/components/accounts/SiteAssignmentManager.tsx` | Admin: assign/unassign supervisors to a site |
| `src/components/accounts/LabourTypeManager.tsx` | Admin: add labour types and set/change their standing daily rate |
| `src/components/accounts/AttendanceTab.tsx` | Enter today's/a past day's worker counts; edit by re-entering the date; **admin-only delete** per day |
| `src/components/accounts/MaterialTab.tsx` | List + add/edit/delete material purchases (**delete admin-only**) |
| `src/components/accounts/ExpensesTab.tsx` | List + add/edit/delete site expenses (**delete admin-only**) |
| `src/components/accounts/PaymentsTab.tsx` | Summary card (total received / spent / profit-loss) + add/edit/delete payments (**delete admin-only**) — only rendered at all for admin/sales_rep |
| `src/lib/site-accounts-service.ts` | Every Supabase query/mutation for this module — `getSites`, `upsertAttendance`, `addMaterialPurchase`, `updateSiteExpense`, `deleteClientPayment`, etc. |
| `src/lib/site-accounts-calc.ts` | Pure helpers: `parseDateOrRange` (used by the historical-data importer too), totals math |
| `src/lib/types/site-accounts.ts` | TypeScript types matching the DB tables exactly |

## 6. Edit & Delete (added after the initial build)

The original 19-task plan only covered *adding* records. A follow-up pass added:

- `updateClientPayment` (new service method — the other three `update*` methods already existed but were never wired to any UI)
- `deleteMaterialPurchase`, `deleteSiteExpense`, `deleteClientPayment`, `deleteAttendance` (all new)

**Rule:** Edit is shown only on rows the user entered (admins see it on every row), matching the owner-or-admin `UPDATE` RLS policy. In the Attendance day editor, another user's entry for that day is shown read-only. **Delete is only ever shown to `admin`** — matching exactly the admin-only `DELETE` policies already in the migration, so a non-admin never sees a button that would just fail.

> **Why the service also checks:** a PostgREST `UPDATE` that RLS blocks is *not* an error — it simply matches 0 rows. So `update*` methods select the updated id back and throw "You can only edit entries you added." when nothing was updated, instead of reporting a false success.

**Clearing a worker count:** emptying a box that already has a saved count saves it as 0 workers / ₹0 (deleting attendance stays admin-only).

**Totals:** site totals come from the `site_totals` view (migration `013_site_totals_view.sql`), summed in the database under the caller's RLS. This replaced summing every row in the browser, which broke past PostgREST's 1,000-row limit. The Attendance tab loads only the recent days it lists plus the date open in the editor.

```mermaid
sequenceDiagram
    participant U as User (any tab)
    participant UI as Tab component
    participant Svc as site-accounts-service.ts
    participant DB as Supabase (RLS-protected)

    U->>UI: Click Edit on a row
    UI->>UI: Pre-fill the Add-dialog with this row's values
    U->>UI: Submit
    UI->>Svc: update*(id, patch)
    Svc->>DB: UPDATE ... WHERE id = ?
    DB-->>Svc: updated row (owner/admin) or 0 rows (RLS) → service throws
    Svc-->>UI: reload the list

    Note over U,UI: Delete button only exists in the DOM if isAdmin
    U->>UI: Click Delete (admin only)
    UI->>U: confirm()
    U->>UI: confirmed
    UI->>Svc: delete*(id)
    Svc->>DB: DELETE ... WHERE id = ? (RLS: is_admin() only)
    DB-->>Svc: OK
    Svc-->>UI: reload the list
```

## 7. Historical data import (real Excel data, done once)

Four real Excel workbooks from the business were imported as historical records, since the sites existed on paper long before this app did:

1. `Poorva soukhyam _plot M34.xlsx` — Poorva's own Attendance / Labour Expenses / MATERIAL / CLIENTCONTRACT PAYMENT sheets.
2. `Site construction Material Detail.xlsx` — material quantity/supplier logs for 4 sites (**no cost column in this file at all**).
3. `4 Site construction work Expense .xlsx` — weekly expense sheets for the same 4 sites.
4. `Daily Construction Attendance 2026.xlsx` — daily attendance for 9 sites total (filled the attendance gap for the 4 sites missing it in file #1/#2).

```mermaid
flowchart LR
    X1[4 real Excel\nworkbooks] -->|xlsx package| Parse[parse.mjs\nreads every sheet,\ncanonicalizes site names,\nparses dates,\nskips duplicate labour-salary lines]
    Parse --> CSV[import-review.csv\n~830 rows]
    CSV -->|human review| Human[User checks ambiguous\nrows, confirms]
    Human --> Insert[insert.mjs\n--confirm flag required\nto actually write]
    Insert -->|validates rate/date/amount\nsanity on every row| DB[(Supabase:\n8 new sites,\n332 attendance,\n111 material,\n196 expenses,\n2 payments)]
    Insert -->|rejects anything\nit can't trust| Review[needs-review.csv\n126 rows left for\nmanual entry via\nthe app's Edit feature]
```

**Why this two-step (parse → review → insert) design, not a one-shot script:** the source spreadsheets are genuinely messy — inconsistent date formats, typos ("maon" for mason), a day's rate sometimes missing, and one site (Poorva) intentionally carrying two different rates per day (the real rate paid to workers vs. a marked-up rate shown to the client). Writing straight to the database risked silently corrupting real financial history. Every row that couldn't be resolved with confidence (no date, no rate, implausible numbers) was excluded and written to `needs-review.csv` instead of guessed.

**Key decisions made during this import** (all from the user, not assumed):
- Skip "Labour Salary" lines inside the expense sheets — the daily Attendance sheets already compute that same money, so including both would double-count.
- For material-purchase rows with quantity/supplier but no cost (4 sites), import them with `amount = 0` as a placeholder — to be filled in later through the Edit feature.
- For Poorva's dual-rate days, keep the lower (real, actually-paid) rate for the cost ledger; the markup is revenue, not cost, and shows up on the payments side instead.

These scripts (`parse.mjs`, `insert.mjs`, `csv-util.mjs`, `inspect-db.mjs`) live under `D:\Realstate CRM\scripts-tmp-import\` — one-off tools, not part of the shipped app, kept only for reference/rerun if more historical data turns up.

## 8. End-to-end: what happens when a supervisor logs today's attendance

```mermaid
sequenceDiagram
    participant Sup as Site Supervisor
    participant Page as /accounts/[siteId]
    participant Tab as AttendanceTab
    participant Svc as site-accounts-service.ts
    participant DB as Supabase

    Sup->>Page: Opens their assigned site
    Page->>DB: getAssignedSiteIds() — confirms this supervisor IS assigned here
    DB-->>Page: OK, allowed
    Page->>Page: showPayments = (role !== 'site_supervisor') → false
    Note over Page: Payments tab is not rendered at all for this user
    Sup->>Tab: Enters mason=3, helper=2 for today
    Tab->>Svc: upsertAttendance(site, type, date, count)
    Svc->>DB: SELECT existing row for (site, type, date)?
    alt Row exists (editing a past entry)
        DB-->>Svc: found — reuse its rate_at_entry, entered_by
    else New row
        DB-->>Svc: not found — snapshot today's labour_types.daily_rate
    end
    Svc->>DB: UPSERT with amount = count x rate_at_entry
    DB-->>Svc: OK (RLS: entered_by matches AND assigned to site)
    Svc-->>Tab: reload list
```

## 9.5 UI walkthrough — what the Site Accounts section actually looks like

```mermaid
flowchart TB
    Nav["Sidebar → Accounts"] --> List["/accounts\nSite list page"]
    List -->|"+ New Site" button, admin only| CreateDlg["CreateSiteDialog\nname, location, client, status"]
    List -->|click a SiteCard| Detail["/accounts/[siteId]\nSite detail page"]
    List -->|"Reports" link, admin only| Reports["/accounts/reports\nCross-site totals table"]

    Detail --> Header["Site header: name, status badge,\nSiteAssignmentManager (admin),\nLabourTypeManager (admin)"]
    Detail --> Tabs{"Tab bar"}
    Tabs --> T1["Attendance"]
    Tabs --> T2["Material"]
    Tabs --> T3["Expenses"]
    Tabs -->|"only if admin/sales_rep"| T4["Payments"]
```

**Site list page (`/accounts`)**
- A grid of `SiteCard` tiles — one per site the logged-in user can see (admin/sales_rep: all sites; supervisor: only their assigned sites, via `getAssignedSiteIds()`).
- Each card shows: site name, location, status badge (Active / Completed / On Hold), and — **only for admin/sales_rep** — the running totals (material + expenses + attendance spend, amount received, profit/loss). A supervisor's card shows none of those money figures, just the site identity and status.
- Admin sees a **"+ New Site"** button → opens `CreateSiteDialog` (name, location, client name, status dropdown).
- Admin sees a **"Reports"** link → `/accounts/reports`, a plain table: one row per site, columns for each cost type, received, and profit/loss, plus a grand-total row at the bottom.

**Site detail page (`/accounts/[siteId]`)**
- Header area: site name + status badge. Admin-only controls here: `SiteAssignmentManager` (a multi-select of which supervisors are assigned to this site) and `LabourTypeManager` (add a labour type like "mason", set/edit its standing `daily_rate`).
- Below the header, a **tab bar**: Attendance | Material | Expenses | (Payments — admin/sales_rep only). Switching tabs just swaps the component rendered under the header; the page itself doesn't reload.

**Attendance tab**
- A form row per labour type defined for the site (from `LabourTypeManager`), each with a worker-count input, for a chosen date (defaults to today, but any past date can be picked to backfill or correct a day).
- Below the form, a **"Recent Days"** table: one row per date, columns per labour type showing worker_count × rate, with a day total. Each row has an **Edit** (pencil — re-opens that date in the form above, pre-filled) and, **admin only**, a **Delete** (trash) that removes every labour-type entry for that day after a `confirm()` prompt.

**Material tab**
- A list of purchases (date, item, quantity, supplier, amount) with a **"+ Add"** button opening a dialog (same dialog reused for edit, pre-filled via `editingRow` state).
- Each row: Edit (anyone who can edit — RLS still checks ownership/admin) and, **admin only**, Delete.

**Expenses tab**
- Same pattern as Material: date, particular, amount; add/edit dialog; admin-only delete.

**Payments tab** (admin/sales_rep only — tab doesn't exist in the DOM for a supervisor)
- A summary card at the top: Total Received, Total Spent (material+expenses+attendance), Profit/Loss.
- Below it, a list of individual payments (date, particular, amount) with the same add/edit/admin-delete pattern as the other tabs.

## 9. Testing this yourself

1. Log in as admin.
2. Go to **Accounts** in the sidebar → you'll see the 8 real sites imported, plus any you create.
3. Open a site → check all 4 tabs load data (Attendance has real daily rows now; Material/Expenses show the imported history; Payments only has data for Poorva).
4. Try editing a row (pencil icon) and deleting one (trash icon, admin-only) — confirm the list refreshes after each.
5. Log in as a `site_supervisor` test account → confirm the Payments tab doesn't appear at all, and that only their assigned site(s) show up on the list page.
6. Check **Accounts → Reports** (admin only) for the cross-site profit/loss rollup.
