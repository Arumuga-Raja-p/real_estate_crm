# Site Accounts Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone "Site Accounts" module (construction sites, labour attendance, material purchases, misc expenses, client payments, role-scoped access, cross-site reports) and import the three existing Excel workbooks' history into it.

**Architecture:** New Supabase tables (migrations `010`/`011`) parallel to, but not linked with, the existing Leads/Properties/Bookings schema. A new `site-accounts-service.ts` (client-side, Supabase-only — see Scope Decisions) mirrors the existing `crm-service.ts` pattern. New pages under `src/app/accounts/**` reuse `DashboardShell` and shadcn components already in the project. A pure, dependency-free calculation module carries the few pieces of real logic (money math, date parsing) so they can be unit-tested without a database.

**Tech Stack:** Next.js 16 (App Router, client components), Supabase/Postgres + RLS, shadcn/ui, Tailwind, TypeScript. New dev-only addition: Vitest (see Scope Decisions) and, for the one-off import script only, the `xlsx` npm package (installed un-saved, not added to `package.json`).

**Spec:** `docs/superpowers/specs/2026-12-09-site-accounts-design.md`

## Scope Decisions (not in the spec — made while planning)

- **No mock/localStorage fallback.** The existing app has a dual-mode design (`crm-service.ts` falls back to an in-memory/localStorage store when Supabase env vars are absent, for offline demo use). The spec doesn't mention this and doubling every task to support it isn't justified for a real-money ledger feature. `site-accounts-service.ts` talks to Supabase only; if Supabase isn't configured, the Accounts pages show an explanatory empty state (same message the rest of the app would effectively be unusable without anyway).
- **No new automated-test framework beyond a minimal, scoped Vitest install.** The repo has zero existing tests and no test runner. Introducing full UI/integration testing here would be a much bigger scope change than this feature justifies, and it isn't how the rest of the codebase is verified (pages are hand-checked in the browser). Vitest is added only to unit-test the handful of pure functions where a silent bug would corrupt money data (amount math, date parsing) — see Task 1. Every other task is verified by running the dev server and checking the behavior in the browser, matching existing project practice.
- **Import is a two-pass, human-reviewed script**, not a fully automatic parser. The three source workbooks contain a real, confirmed-by-inspection ambiguity: dates typed in DD/MM (Indian) order but auto-converted by Excel's US-locale date parser whenever the day is ≤ 12 (e.g. a cell meant as "1 Oct" and a cell meant as "10 Jan" are indistinguishable once Excel has silently turned both into its own date object). No code can safely resolve that guess for money records; the script surfaces every ambiguous date for a human to confirm or correct before any row is inserted. See Task 19.

## Global Constraints

- Next.js 16 App Router, client components only (`'use client'`), matching every existing page in `src/app/**`.
- Supabase/Postgres with RLS; every new table gets RLS enabled and policies written using the existing `public.is_admin()` helper pattern from `001_initial_schema.sql`.
- UUID primary keys via `uuid_generate_v4()`, `TIMESTAMPTZ NOT NULL DEFAULT NOW()` for `created_at`/`updated_at`, matching every existing table.
- Money columns are `NUMERIC(12,2)` (or `NUMERIC(10,2)` for rates), never `FLOAT`/`REAL`.
- `profiles.role` CHECK constraint gains exactly one new value, `site_supervisor`; no other role values are introduced.
- Client Payment data is readable/writable by `admin` and `sales_rep` only — never by `site_supervisor` (confirmed anti-goal in the spec).
- A `site_supervisor` only ever sees sites present in `site_assignments` for their `user_id`.
- `labour_attendance.rate_at_entry` and `.amount` are snapshotted at insert time and never recomputed when `labour_types.daily_rate` later changes.
- Migration file numbering continues from the existing highest, `009` (present but empty in the repo) — new files are `010_site_supervisor_role.sql` and `011_site_accounts.sql`.

## Review Focus

- Fractional worker counts (e.g. the source data's "fitter (19 1/2)") must compute the correct amount, not truncate or error on the `.5`.
- Editing a labour type's daily rate must never change the stored `amount`/`rate_at_entry` on attendance rows entered before the change.
- A `site_supervisor` querying a site they are not assigned to, or querying `client_payments` at all, must get nothing back from Postgres itself (RLS), not just a hidden UI element.
- A brand-new site with zero attendance/material/expense/payment rows must show a profit/loss of exactly 0, not `NaN` or a thrown error.
- Import-time dates that are ambiguous (Excel-native date, day-of-month ≤ 12) must be flagged for human confirmation rather than silently guessed, since a wrong guess corrupts real financial history.

---

## Task 1: Minimal Vitest setup + pure calculation module

**Files:**
- Create: `vitest.config.ts`
- Modify: `package.json` (add `vitest` devDependency, add `"test": "vitest run"` script)
- Create: `src/lib/site-accounts-calc.ts`
- Test: `src/lib/site-accounts-calc.test.ts`

**Interfaces:**
- Produces: `calcAttendanceAmount(workerCount: number, dailyRate: number): number`, `calcProfitLoss(totalReceived: number, totalLabour: number, totalMaterial: number, totalExpenses: number): number`, `calcSiteTotals(rows: { labour: number[]; material: number[]; expenses: number[]; payments: number[] }): { totalLabour: number; totalMaterial: number; totalExpenses: number; totalReceived: number; profitLoss: number }`, `parseDateOrRange(raw: string, defaultYear: number): { isoDate: string; rangeLabel?: string; ambiguous: boolean }`.

- [ ] **Step 1: Install Vitest**

Run: `npm install -D vitest`

- [ ] **Step 2: Add `vitest.config.ts`** (default Node environment, no plugins needed — these are pure TS functions) and add `"test": "vitest run"` to `package.json` scripts.

- [ ] **Step 3: Write failing tests** in `src/lib/site-accounts-calc.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { calcAttendanceAmount, calcProfitLoss, calcSiteTotals, parseDateOrRange } from './site-accounts-calc';

describe('calcAttendanceAmount', () => {
  it('handles fractional worker counts', () => {
    expect(calcAttendanceAmount(19.5, 1400)).toBe(27300);
  });
  it('handles whole counts', () => {
    expect(calcAttendanceAmount(8, 1200)).toBe(9600);
  });
});

describe('calcProfitLoss', () => {
  it('nets all three expense categories against payments received', () => {
    expect(calcProfitLoss(100000, 30000, 20000, 5000)).toBe(45000);
  });
});

describe('calcSiteTotals', () => {
  it('returns all zeros for a site with no rows', () => {
    const result = calcSiteTotals({ labour: [], material: [], expenses: [], payments: [] });
    expect(result).toEqual({ totalLabour: 0, totalMaterial: 0, totalExpenses: 0, totalReceived: 0, profitLoss: 0 });
  });
});

describe('parseDateOrRange', () => {
  it('parses an unambiguous DD-MM-YYYY string', () => {
    expect(parseDateOrRange('13-10-2026', 2026)).toEqual({ isoDate: '2026-10-13', ambiguous: false });
  });
  it('parses an unambiguous DD/MM/YYYY string', () => {
    expect(parseDateOrRange('17/06/2026', 2026)).toEqual({ isoDate: '2026-06-17', ambiguous: false });
  });
  it('takes the end date of a range and keeps the label', () => {
    expect(parseDateOrRange('11oct - 17oct', 2026)).toEqual({ isoDate: '2026-10-17', rangeLabel: '11oct - 17oct', ambiguous: false });
  });
  it('flags a day <= 12 numeric date as ambiguous instead of guessing', () => {
    // e.g. "10/01/2026" could mean 10 Jan or, if really DD/MM typed and
    // misread, something else entirely — day <= 12 on both sides is unsafe to resolve automatically.
    const result = parseDateOrRange('10/01/2026', 2026);
    expect(result.ambiguous).toBe(true);
  });
});
```

- [ ] **Step 4: Run tests to verify they fail**

Run: `npx vitest run src/lib/site-accounts-calc.test.ts`
Expected: FAIL — module `./site-accounts-calc` has no exports yet.

- [ ] **Step 5: Implement `src/lib/site-accounts-calc.ts`**

`calcAttendanceAmount`/`calcProfitLoss`: straightforward arithmetic, round to 2 decimal places (`Math.round(x * 100) / 100`) to avoid floating-point drift in money values.

`calcSiteTotals`: sum each array (0 for empty), then call the two functions above.

`parseDateOrRange(raw, defaultYear)`: trim the string; if it contains a range separator (`-`, `--`, or `to`) between two day/month tokens (matches the source formats `"11oct - 17oct"`, `"19/10--24/10"`, `"01oct -10 oct"`), parse the *second* token as the date (using `defaultYear`) and return the original string as `rangeLabel`. Otherwise, try `DD-MM-YYYY` and `DD/MM/YYYY` patterns directly (unambiguous — these are plain text, not Excel-native dates, so day/month order is exactly as typed). For a numeric date where both day and month tokens are ≤ 12 and the format is ambiguous as to which is which (this only applies to the raw numeric `D/M/YYYY`-shaped strings that could be misread, i.e. when the string's two leading numeric parts are both ≤ 12), set `ambiguous: true` and return a best-effort `isoDate` guess anyway (so a human reviewer has something to look at and correct, not a blank).

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run src/lib/site-accounts-calc.test.ts`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add vitest.config.ts package.json package-lock.json src/lib/site-accounts-calc.ts src/lib/site-accounts-calc.test.ts
git commit -m "feat: add site-accounts money/date calculation helpers"
```

---

## Task 2: `site_supervisor` role

**Files:**
- Create: `supabase/migrations/010_site_supervisor_role.sql`
- Modify: `src/app/api/admin/employees/route.ts:36` (role validation)
- Modify: `src/app/api/admin/employees/[id]/route.ts` (if it re-validates role on update — check and apply the same change)
- Modify: `src/lib/types/crm.ts:1` (`UserRole` union)
- Modify: `src/app/team/page.tsx` (role `Select` options, role badge label/icon)

**Interfaces:**
- Produces: `UserRole = 'admin' | 'sales_rep' | 'site_supervisor'` (exported from `src/lib/types/crm.ts`, used by Task 13's assignment UI and every later RLS policy).

- [ ] **Step 1: Write the migration**

```sql
-- 010_site_supervisor_role.sql
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('admin', 'sales_rep', 'site_supervisor'));
```

(Find the constraint's actual name first with `\d profiles` or by inspecting `001_initial_schema.sql:16` — it's an inline `CHECK`, so confirm the auto-generated name via `SELECT conname FROM pg_constraint WHERE conrelid = 'public.profiles'::regclass;` before writing the `DROP CONSTRAINT` line, and use the real name.)

- [ ] **Step 2: Apply the migration** to the dev Supabase project and verify: `INSERT`/`UPDATE` a test profile row with `role = 'site_supervisor'` succeeds; `'something_else'` still fails.

- [ ] **Step 3: Update `UserRole` in `src/lib/types/crm.ts:1`** to `'admin' | 'sales_rep' | 'site_supervisor'`.

- [ ] **Step 4: Update `src/app/api/admin/employees/route.ts:36`** — change the validation to `(role !== 'admin' && role !== 'sales_rep' && role !== 'site_supervisor')` and the error message to list all three. Check `src/app/api/admin/employees/[id]/route.ts` for the same pattern and apply identically if present.

- [ ] **Step 5: Update `src/app/team/page.tsx`** — add a `SelectItem value="site_supervisor"` next to the existing `admin`/`sales_rep` options in the invite dialog, and extend the role badge rendering (currently a ternary at `:272` and `:284-285`) to a three-way switch with a label ("Site Supervisor") and icon (reuse `UserCheck` or pick another `lucide-react` icon — e.g. `HardHat` if available, else `UserCheck`).

- [ ] **Step 6: Manual verification** — run `npm run dev`, sign in as admin, open Team, invite a new user with role "Site Supervisor", confirm the account is created and the badge renders correctly.

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/010_site_supervisor_role.sql src/app/api/admin/employees/route.ts src/lib/types/crm.ts src/app/team/page.tsx
git commit -m "feat: add site_supervisor role"
```

---

## Task 3: Site Accounts schema + RLS

**Files:**
- Create: `supabase/migrations/011_site_accounts.sql`

**Interfaces:**
- Produces: tables `construction_sites`, `site_assignments`, `labour_types`, `labour_attendance`, `material_purchases`, `site_expenses`, `client_payments`; helper function `public.is_assigned_to_site(p_site_id uuid)`.

- [ ] **Step 1: Write the migration.** Follow `001_initial_schema.sql`'s structure (numbered sections, RLS block at the end). Exact columns, matching the design doc:

```sql
CREATE TABLE public.construction_sites (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  location TEXT,
  client_name TEXT,
  status TEXT NOT NULL CHECK (status IN ('Active', 'Completed', 'On Hold')) DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.site_assignments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  site_id UUID NOT NULL REFERENCES public.construction_sites(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(site_id, user_id)
);

CREATE TABLE public.labour_types (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  site_id UUID NOT NULL REFERENCES public.construction_sites(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  daily_rate NUMERIC(10,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(site_id, name)
);

CREATE TABLE public.labour_attendance (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  site_id UUID NOT NULL REFERENCES public.construction_sites(id) ON DELETE CASCADE,
  labour_type_id UUID NOT NULL REFERENCES public.labour_types(id) ON DELETE RESTRICT,
  work_date DATE NOT NULL,
  worker_count NUMERIC(4,1) NOT NULL,
  rate_at_entry NUMERIC(10,2) NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  entered_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(site_id, labour_type_id, work_date)
);

CREATE TABLE public.material_purchases (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  site_id UUID NOT NULL REFERENCES public.construction_sites(id) ON DELETE CASCADE,
  purchase_date DATE NOT NULL,
  item TEXT NOT NULL,
  quantity TEXT,
  supplier TEXT,
  amount NUMERIC(12,2) NOT NULL,
  entered_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.site_expenses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  site_id UUID NOT NULL REFERENCES public.construction_sites(id) ON DELETE CASCADE,
  expense_date DATE NOT NULL,
  particular TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  entered_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.client_payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  site_id UUID NOT NULL REFERENCES public.construction_sites(id) ON DELETE CASCADE,
  payment_date DATE NOT NULL,
  particular TEXT,
  amount NUMERIC(12,2) NOT NULL,
  entered_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_labour_attendance_site_date ON public.labour_attendance(site_id, work_date);
CREATE INDEX idx_material_purchases_site_date ON public.material_purchases(site_id, purchase_date);
CREATE INDEX idx_site_expenses_site_date ON public.site_expenses(site_id, expense_date);
CREATE INDEX idx_client_payments_site_date ON public.client_payments(site_id, payment_date);
```

Then RLS:

```sql
ALTER TABLE public.construction_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.labour_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.labour_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_payments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_assigned_to_site(p_site_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.site_assignments
    WHERE site_id = p_site_id AND user_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- construction_sites, labour_types: readable by any authenticated user
-- (supervisors need to read their own sites' names/rates); write = admin only.
CREATE POLICY "Allow authenticated read sites" ON public.construction_sites
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Allow admin manage sites" ON public.construction_sites
  FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY "Allow authenticated read labour_types" ON public.labour_types
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Allow admin manage labour_types" ON public.labour_types
  FOR ALL TO authenticated USING (public.is_admin());

-- site_assignments: admin manages; a user can read their own assignment rows
-- (so the client can know which sites to show them).
CREATE POLICY "Allow read own assignments" ON public.site_assignments
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Allow admin manage assignments" ON public.site_assignments
  FOR INSERT, UPDATE, DELETE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- labour_attendance / material_purchases / site_expenses: admin + sales_rep
-- see/add everything; site_supervisor only within assigned sites; edits
-- restricted to the row's own author or admin; deletes admin-only.
CREATE POLICY "Allow site-scoped read attendance" ON public.labour_attendance
  FOR SELECT TO authenticated USING (
    public.is_admin() OR
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'sales_rep' OR
    public.is_assigned_to_site(site_id)
  );
CREATE POLICY "Allow site-scoped insert attendance" ON public.labour_attendance
  FOR INSERT TO authenticated WITH CHECK (
    public.is_admin() OR
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'sales_rep' OR
    public.is_assigned_to_site(site_id)
  );
CREATE POLICY "Allow owner-or-admin update attendance" ON public.labour_attendance
  FOR UPDATE TO authenticated USING (entered_by = auth.uid() OR public.is_admin());
CREATE POLICY "Allow admin delete attendance" ON public.labour_attendance
  FOR DELETE TO authenticated USING (public.is_admin());
-- (repeat the same four policies, same conditions, for material_purchases and site_expenses)

-- client_payments: admin + sales_rep only, full stop. No policy at all for
-- site_supervisor means default-deny.
CREATE POLICY "Allow admin/sales_rep read payments" ON public.client_payments
  FOR SELECT TO authenticated USING (
    public.is_admin() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'sales_rep'
  );
CREATE POLICY "Allow admin/sales_rep insert payments" ON public.client_payments
  FOR INSERT TO authenticated WITH CHECK (
    public.is_admin() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'sales_rep'
  );
CREATE POLICY "Allow owner-or-admin update payments" ON public.client_payments
  FOR UPDATE TO authenticated USING (entered_by = auth.uid() OR public.is_admin());
CREATE POLICY "Allow admin delete payments" ON public.client_payments
  FOR DELETE TO authenticated USING (public.is_admin());
```

- [ ] **Step 2: Apply the migration** to the dev Supabase project.

- [ ] **Step 3: Manual RLS verification (Review Focus item).** Using the Supabase SQL editor (or two logged-in browser sessions once Task 6's service layer exists), as a `site_supervisor` test account with one assignment: confirm `SELECT * FROM construction_sites` where the supervisor is unassigned returns no attendance rows for that site, and `SELECT * FROM client_payments` returns zero rows regardless of site. As the same account, confirm inserting an attendance row for an assigned site succeeds and for an unassigned site fails.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/011_site_accounts.sql
git commit -m "feat: add site accounts schema and RLS policies"
```

---

## Task 4: Site Accounts types

**Files:**
- Create: `src/lib/types/site-accounts.ts`

**Interfaces:**
- Produces: `SiteStatus`, `ConstructionSite`, `SiteAssignment`, `LabourType`, `LabourAttendance`, `MaterialPurchase`, `SiteExpense`, `ClientPayment`, `SiteTotals` (all exported interfaces/types, field names matching Task 3's columns exactly).

- [ ] **Step 1: Write the file**, following the style of `src/lib/types/crm.ts` (plain interfaces, optional fields as `?: ... | null`, no classes):

```ts
export type SiteStatus = 'Active' | 'Completed' | 'On Hold';

export interface ConstructionSite {
  id: string; name: string; location?: string | null; client_name?: string | null;
  status: SiteStatus; created_at: string; updated_at: string;
}

export interface SiteAssignment {
  id: string; site_id: string; user_id: string; created_at: string;
}

export interface LabourType {
  id: string; site_id: string; name: string; daily_rate: number; is_active: boolean; created_at: string;
}

export interface LabourAttendance {
  id: string; site_id: string; labour_type_id: string; work_date: string;
  worker_count: number; rate_at_entry: number; amount: number;
  entered_by?: string | null; notes?: string | null; created_at: string; updated_at: string;
  labour_type?: LabourType;
}

export interface MaterialPurchase {
  id: string; site_id: string; purchase_date: string; item: string; quantity?: string | null;
  supplier?: string | null; amount: number; entered_by?: string | null; notes?: string | null;
  created_at: string; updated_at: string;
}

export interface SiteExpense {
  id: string; site_id: string; expense_date: string; particular: string; amount: number;
  entered_by?: string | null; notes?: string | null; created_at: string; updated_at: string;
}

export interface ClientPayment {
  id: string; site_id: string; payment_date: string; particular?: string | null; amount: number;
  entered_by?: string | null; notes?: string | null; created_at: string; updated_at: string;
}

export interface SiteTotals {
  totalLabour: number; totalMaterial: number; totalExpenses: number; totalReceived: number; profitLoss: number;
}
```

- [ ] **Step 2: Verify the project still typechecks.**

Run: `npx tsc --noEmit`
Expected: no new errors (this file has no consumers yet).

- [ ] **Step 3: Commit**

```bash
git add src/lib/types/site-accounts.ts
git commit -m "feat: add site accounts TypeScript types"
```

---

## Task 5: Sites, assignments and labour types service

**Files:**
- Create: `src/lib/site-accounts-service.ts`

**Interfaces:**
- Consumes: `createClient` from `@/lib/supabase/client` (returns `null` when unconfigured, per existing pattern); types from Task 4.
- Produces: `siteAccountsService.getSites(): Promise<ConstructionSite[]>`, `.getSite(id: string): Promise<ConstructionSite | null>`, `.createSite(input: Pick<ConstructionSite, 'name'|'location'|'client_name'>): Promise<ConstructionSite>`, `.updateSiteStatus(id: string, status: SiteStatus): Promise<void>`, `.getAssignedSiteIds(userId: string): Promise<string[]>`, `.getSiteAssignments(siteId: string): Promise<SiteAssignment[]>`, `.assignUserToSite(siteId: string, userId: string): Promise<void>`, `.unassignUserFromSite(siteId: string, userId: string): Promise<void>`, `.getLabourTypes(siteId: string): Promise<LabourType[]>`, `.createLabourType(siteId: string, name: string, dailyRate: number): Promise<LabourType>`, `.updateLabourTypeRate(id: string, dailyRate: number): Promise<void>`.

- [ ] **Step 1: Write the file.** Start with:

```ts
import { createClient } from './supabase/client';
import { ConstructionSite, SiteAssignment, LabourType, SiteStatus } from './types/site-accounts';

function requireClient() {
  const supabase = createClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export const siteAccountsService = {
  async getSites(): Promise<ConstructionSite[]> {
    const { data, error } = await requireClient().from('construction_sites').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data as ConstructionSite[];
  },
  // ... remaining methods follow the same shape: requireClient(), a single
  // .from(table).select/insert/update(...), throw on error, return typed data.
};
```

Each remaining method is a single-table Supabase call exactly as described in the Interfaces block above — no method needs more than one query. `getAssignedSiteIds` selects `site_id` from `site_assignments` filtered by `user_id` and maps to `string[]`. `assignUserToSite`/`unassignUserFromSite` insert/delete a `site_assignments` row. `createLabourType` inserts into `labour_types` with `is_active: true`.

- [ ] **Step 2: Manual verification.** From a scratch Node REPL or a temporary page, call `siteAccountsService.getSites()` against the dev database (empty array expected pre-import) and `createSite()` then `getSites()` again to confirm round-trip.

- [ ] **Step 3: Commit**

```bash
git add src/lib/site-accounts-service.ts
git commit -m "feat: add sites/assignments/labour-types service"
```

---

## Task 6: Labour attendance service

**Files:**
- Modify: `src/lib/site-accounts-service.ts`

**Interfaces:**
- Consumes: `calcAttendanceAmount` from `./site-accounts-calc` (Task 1); `LabourAttendance`, `LabourType` from Task 4.
- Produces: `siteAccountsService.getAttendance(siteId: string, workDate?: string): Promise<LabourAttendance[]>`, `.upsertAttendance(input: { siteId: string; labourTypeId: string; workDate: string; workerCount: number; enteredBy: string }): Promise<LabourAttendance>`.

- [ ] **Step 1: Write the failing test** for the one piece of real logic here — that the rate is snapshotted and never recalculated from a since-changed `labour_types.daily_rate` (Review Focus item). Since this needs a live Supabase call, this is a manual verification, not a Vitest test (consistent with the Scope Decision that DB-touching code isn't unit-tested here); write it as an explicit manual step instead:

Manual check script (run once against dev DB, not committed as a test): create a labour type at rate 1000, call `upsertAttendance` for day 1 with `workerCount: 2` → expect `amount: 2000`. Update the labour type's rate to 1200. Call `getAttendance` for day 1 again → expect the existing row's `amount` still `2000` and `rate_at_entry` still `1000`.

- [ ] **Step 2: Implement `upsertAttendance`.** Read the labour type's current `daily_rate` (one query), compute `amount = calcAttendanceAmount(workerCount, dailyRate)`, then `upsert` into `labour_attendance` on the `(site_id, labour_type_id, work_date)` unique constraint (Supabase `.upsert(row, { onConflict: 'site_id,labour_type_id,work_date' })`) — this is what gives the "editing today's entry doesn't error" behavior decided in the spec. Set `rate_at_entry` and `amount` only on insert; Supabase's upsert will overwrite them on conflict too, which is correct here since the user is explicitly re-entering today's count (recompute with the *current* rate is right for an edit still happening today — only rows from a *previous* day, after the rate later changes, must stay frozen, which holds because this upsert path is never invoked for a past `work_date`).

`getAttendance(siteId, workDate?)`: select from `labour_attendance` joined to `labour_type:labour_types(*)`, filtered by `site_id` and optionally `work_date`, ordered by `work_date desc`.

- [ ] **Step 3: Run the manual check from Step 1** against the dev database and confirm the expected values.

- [ ] **Step 4: Commit**

```bash
git add src/lib/site-accounts-service.ts
git commit -m "feat: add labour attendance service with rate snapshotting"
```

---

## Task 7: Material purchases service

**Files:**
- Modify: `src/lib/site-accounts-service.ts`

**Interfaces:**
- Produces: `siteAccountsService.getMaterialPurchases(siteId: string): Promise<MaterialPurchase[]>`, `.addMaterialPurchase(input: Omit<MaterialPurchase, 'id'|'created_at'|'updated_at'>): Promise<MaterialPurchase>`, `.updateMaterialPurchase(id: string, patch: Partial<Pick<MaterialPurchase,'item'|'quantity'|'supplier'|'amount'>>): Promise<void>`.

- [ ] **Step 1: Implement the three methods** — straightforward select/insert/update on `material_purchases`, ordered by `purchase_date desc`, same shape as Task 5's methods.

- [ ] **Step 2: Manual verification** — add a purchase via a temporary call, confirm it appears in `getMaterialPurchases`.

- [ ] **Step 3: Commit**

```bash
git add src/lib/site-accounts-service.ts
git commit -m "feat: add material purchases service"
```

---

## Task 8: Site expenses service

**Files:**
- Modify: `src/lib/site-accounts-service.ts`

**Interfaces:**
- Produces: `siteAccountsService.getSiteExpenses(siteId: string): Promise<SiteExpense[]>`, `.addSiteExpense(input: Omit<SiteExpense, 'id'|'created_at'|'updated_at'>): Promise<SiteExpense>`, `.updateSiteExpense(id: string, patch: Partial<Pick<SiteExpense,'particular'|'amount'>>): Promise<void>`.

- [ ] **Step 1: Implement**, mirroring Task 7 exactly but against `site_expenses`, ordered by `expense_date desc`.

- [ ] **Step 2: Manual verification**, same pattern as Task 7.

- [ ] **Step 3: Commit**

```bash
git add src/lib/site-accounts-service.ts
git commit -m "feat: add site expenses service"
```

---

## Task 9: Client payments + site totals service

**Files:**
- Modify: `src/lib/site-accounts-service.ts`

**Interfaces:**
- Consumes: `calcSiteTotals` from `./site-accounts-calc` (Task 1).
- Produces: `siteAccountsService.getClientPayments(siteId: string): Promise<ClientPayment[]>`, `.addClientPayment(input: Omit<ClientPayment,'id'|'created_at'|'updated_at'>): Promise<ClientPayment>`, `.getSiteTotals(siteId: string): Promise<SiteTotals>`.

- [ ] **Step 1: Implement `getClientPayments`/`addClientPayment`**, same shape as Task 7/8 against `client_payments`.

- [ ] **Step 2: Implement `getSiteTotals(siteId)`.** Run four `select('amount')` queries (one per table: `labour_attendance`, `material_purchases`, `site_expenses`, `client_payments`, each filtered by `site_id`) in parallel via `Promise.all`, map each result to a `number[]` of `amount`, and pass to `calcSiteTotals` from Task 1. This is the one place `client_payments` totals feed into a number a `site_supervisor` will indirectly see (the site's overall balance card) — confirm against the spec: **the spec's anti-goal is a supervisor seeing "client payment amounts or profit margins," not the site's total profit/loss figure being computed at all for pages they can reach.** Since `getSiteTotals` is only called from pages a supervisor doesn't have RLS access to render fully (Task 14 renders the Payments-derived parts of the summary card only for admin/sales_rep — see that task), this is safe, but call it out explicitly in Task 14's implementation so the UI doesn't regress this.

- [ ] **Step 3: Manual verification** — for a site with no rows, confirm `getSiteTotals` returns all zeros (Review Focus item, exercised end-to-end here against the real RLS-protected queries, complementing Task 1's pure-function unit test).

- [ ] **Step 4: Commit**

```bash
git add src/lib/site-accounts-service.ts
git commit -m "feat: add client payments and site totals service"
```

---

## Task 10: Accounts nav entry

**Files:**
- Modify: `src/components/layout/AppSidebar.tsx:60-72`

**Interfaces:**
- Consumes: `currentUser` (already in scope in `AppSidebar`).

- [ ] **Step 1: Add a nav item** to the `navItems` array (before the admin-only block, visible to all roles): `{ href: '/accounts', label: 'Site Accounts', icon: Wallet }` (import `Wallet` from `lucide-react`, matching the existing import style at the top of the file).

- [ ] **Step 2: Manual verification** — run the dev server, confirm "Site Accounts" appears in the sidebar for all three roles and highlights correctly when active (reuses the existing `isActive` logic unmodified).

- [ ] **Step 3: Commit**

```bash
git add src/components/layout/AppSidebar.tsx
git commit -m "feat: add Site Accounts nav entry"
```

---

## Task 11: Accounts overview page

**Files:**
- Create: `src/app/accounts/page.tsx`
- Create: `src/components/accounts/SiteCard.tsx`
- Create: `src/components/accounts/CreateSiteDialog.tsx`

**Interfaces:**
- Consumes: `siteAccountsService.getSites`, `.createSite`, `.getAssignedSiteIds` (Task 5); `calcSiteTotals`/`getSiteTotals` (Task 9); `crmService.getCurrentUser` (existing); `DashboardShell` (existing).
- Produces: route `/accounts`.

- [ ] **Step 1: Write `CreateSiteDialog.tsx`** — a shadcn `Dialog` with `name`/`location`/`client_name` `Input`s and a submit button calling `siteAccountsService.createSite`, modeled directly on `src/app/team/page.tsx`'s invite dialog (`Dialog`/`DialogContent`/`DialogFooter`, `useState` per field, `toast.success`/`toast.error` on result). Rendered only when `currentUser.role === 'admin'`.

- [ ] **Step 2: Write `SiteCard.tsx`** — a `Card` taking `{ site: ConstructionSite; totals: SiteTotals; role: UserRole }` props; shows site name/location/status badge, total spent (`totalLabour + totalMaterial + totalExpenses`), and — **only when `role !== 'site_supervisor'`** — total received and profit/loss (colored green/red by sign). Wrapped in a `Link` to `/accounts/${site.id}`.

- [ ] **Step 3: Write `src/app/accounts/page.tsx`.** On mount: load `currentUser` via `crmService.getCurrentUser()`/`refreshCurrentUser()` (same pattern as `src/app/team/page.tsx:42-58`); load `siteAccountsService.getSites()`; if role is `site_supervisor`, also load `getAssignedSiteIds(currentUser.id)` and filter the sites list to that set before fetching totals. Fetch `getSiteTotals` for each visible site in parallel. Render a responsive grid of `SiteCard`s inside `DashboardShell` (title "Site Accounts"), an admin-only "+ New Site" button opening `CreateSiteDialog`, and — admin-only — a "View Overall Report" link to `/accounts/reports` (Task 18). Use `EmptyState` (existing component) when the visible list is empty.

- [ ] **Step 4: Manual verification** — run the dev server; as admin, create two sites and confirm both render with zeroed totals; as a test `site_supervisor` account with no assignments, confirm the page shows the empty state and no "+ New Site"/report link.

- [ ] **Step 5: Commit**

```bash
git add src/app/accounts/page.tsx src/components/accounts/SiteCard.tsx src/components/accounts/CreateSiteDialog.tsx
git commit -m "feat: add Site Accounts overview page"
```

---

## Task 12: Site detail shell + admin settings

**Files:**
- Create: `src/app/accounts/[siteId]/page.tsx`
- Create: `src/components/accounts/LabourTypeManager.tsx`
- Create: `src/components/accounts/SiteAssignmentManager.tsx`

**Interfaces:**
- Consumes: `siteAccountsService.getSite/.getLabourTypes/.createLabourType/.updateLabourTypeRate/.getSiteAssignments/.assignUserToSite/.unassignUserFromSite` (Task 5); `crmService.getAllProfiles` (existing, to list supervisors to assign).
- Produces: route `/accounts/[siteId]`; renders child tab components from Tasks 13–16 (none exist yet in this task — stub each tab's content with a placeholder `<div>` so the shell is independently testable, then Tasks 13–16 fill them in).

- [ ] **Step 1: Write the page shell.** Follow `src/app/leads/[id]/page.tsx`'s param pattern: `const { siteId } = use(params)` (Next 16 async params via `use()`). Load `currentUser`, the site (redirect/404-style message if `null` or if a `site_supervisor` isn't assigned to it — `getAssignedSiteIds` check), and render `DashboardShell` with the site name as title. Below the header, a shadcn `Tabs` component (`src/components/ui/tabs.tsx`) with triggers: "Attendance", "Material", "Expenses", and — **only if `currentUser.role !== 'site_supervisor'`** — "Payments". Tab content for each is a placeholder for now.

- [ ] **Step 2: Write `LabourTypeManager.tsx`** (admin-only, rendered in a "Settings" collapsible/section on this page) — list existing `LabourType`s with their rate (inline-editable `Input` calling `updateLabourTypeRate` on blur) and a small form to add a new one (`name` + `daily_rate` calling `createLabourType`).

- [ ] **Step 3: Write `SiteAssignmentManager.tsx`** (admin-only, same Settings section) — list current assignees (cross-reference `getSiteAssignments` with `crmService.getAllProfiles` for names), a `Select` of profiles with `role === 'site_supervisor'` not yet assigned, and an "Assign" button calling `assignUserToSite`; a remove button per row calling `unassignUserFromSite`.

- [ ] **Step 4: Manual verification** — as admin, open a site, add a labour type, change its rate, assign a test supervisor; as that supervisor, confirm the site now appears on `/accounts` and opens without the "Payments" tab.

- [ ] **Step 5: Commit**

```bash
git add src/app/accounts/\[siteId\]/page.tsx src/components/accounts/LabourTypeManager.tsx src/components/accounts/SiteAssignmentManager.tsx
git commit -m "feat: add site detail shell with labour-type and assignment management"
```

---

## Task 13: Attendance tab

**Files:**
- Create: `src/components/accounts/AttendanceTab.tsx`
- Modify: `src/app/accounts/[siteId]/page.tsx` (wire the real component into the "Attendance" tab content from Task 12)

**Interfaces:**
- Consumes: `siteAccountsService.getLabourTypes`, `.getAttendance`, `.upsertAttendance` (Tasks 5–6).

- [ ] **Step 1: Write `AttendanceTab.tsx`.** Props: `{ siteId: string; currentUserId: string }`. On mount, load `getLabourTypes(siteId)` and `getAttendance(siteId)`. Default view: today's date, one row per active labour type with a numeric stepper (`Input type="number" step="0.5"`, supporting the half-day counts seen in the source data) pre-filled from any existing row for today (so re-opening the page to correct a count edits in place, not duplicates — matches Task 6's upsert). A date picker (existing `DatePicker` component) to view/edit a past day. "Save" calls `upsertAttendance` once per changed row. Below the day editor, a simple table of recent days with each labour type's count and that day's total amount.

- [ ] **Step 2: Wire it into `src/app/accounts/[siteId]/page.tsx`**'s "Attendance" tab content, replacing the Task 12 placeholder.

- [ ] **Step 3: Manual verification (Review Focus item)** — enter a fractional count like `19.5` for a labour type with rate 1400, save, confirm the displayed amount is `27300`; change today's count and re-save, confirm it updates the same row rather than erroring or duplicating.

- [ ] **Step 4: Commit**

```bash
git add src/components/accounts/AttendanceTab.tsx src/app/accounts/\[siteId\]/page.tsx
git commit -m "feat: add labour attendance entry tab"
```

---

## Task 14: Material tab

**Files:**
- Create: `src/components/accounts/MaterialTab.tsx`
- Modify: `src/app/accounts/[siteId]/page.tsx`

**Interfaces:**
- Consumes: `siteAccountsService.getMaterialPurchases`, `.addMaterialPurchase` (Task 7).

- [ ] **Step 1: Write `MaterialTab.tsx`.** Props: `{ siteId: string; currentUserId: string }`. A list of purchases (date, item, quantity, supplier, amount) with a running total, and a shadcn `Dialog` "+ Add Purchase" form (`DatePicker`, `Input` for item/quantity/supplier/amount) calling `addMaterialPurchase`.

- [ ] **Step 2: Wire it into the page's "Material" tab.**

- [ ] **Step 3: Manual verification** — add two purchases, confirm the list and running total update.

- [ ] **Step 4: Commit**

```bash
git add src/components/accounts/MaterialTab.tsx src/app/accounts/\[siteId\]/page.tsx
git commit -m "feat: add material purchases tab"
```

---

## Task 15: Expenses tab

**Files:**
- Create: `src/components/accounts/ExpensesTab.tsx`
- Modify: `src/app/accounts/[siteId]/page.tsx`

**Interfaces:**
- Consumes: `siteAccountsService.getSiteExpenses`, `.addSiteExpense` (Task 8).

- [ ] **Step 1: Write `ExpensesTab.tsx`**, structurally identical to `MaterialTab.tsx` (Task 14) but against `site_expenses` (date, particular, amount — no item/quantity/supplier fields).

- [ ] **Step 2: Wire it into the page's "Expenses" tab.**

- [ ] **Step 3: Manual verification** — same pattern as Task 14.

- [ ] **Step 4: Commit**

```bash
git add src/components/accounts/ExpensesTab.tsx src/app/accounts/\[siteId\]/page.tsx
git commit -m "feat: add misc site expenses tab"
```

---

## Task 16: Payments tab + profit/loss

**Files:**
- Create: `src/components/accounts/PaymentsTab.tsx`
- Modify: `src/app/accounts/[siteId]/page.tsx`

**Interfaces:**
- Consumes: `siteAccountsService.getClientPayments`, `.addClientPayment`, `.getSiteTotals` (Task 9).

- [ ] **Step 1: Write `PaymentsTab.tsx`.** Props: `{ siteId: string; currentUserId: string }`. A summary card at the top showing `getSiteTotals(siteId)`'s `totalReceived`, total spent (`totalLabour+totalMaterial+totalExpenses`), and `profitLoss` (green if ≥ 0, red if negative). Below it, a list of payments with an "+ Add Payment" dialog (date, particular, amount) calling `addClientPayment`.

- [ ] **Step 2: Wire it into the page's "Payments" tab** — and confirm (per Task 12 Step 1) this tab's trigger/content is entirely absent from the DOM for `site_supervisor`, not just visually hidden, since this is the component carrying the one piece of data the spec's anti-goal names explicitly.

- [ ] **Step 3: Manual verification** — add a payment, confirm the profit/loss figure matches `payment − (labour+material+expenses)` entered in earlier tasks' manual tests for the same site; log in as the assigned test supervisor and confirm no "Payments" tab/trigger is rendered at all (inspect the DOM, not just visually).

- [ ] **Step 4: Commit**

```bash
git add src/components/accounts/PaymentsTab.tsx src/app/accounts/\[siteId\]/page.tsx
git commit -m "feat: add client payments tab with profit/loss summary"
```

---

## Task 17: Overall Reports page (admin-only)

**Files:**
- Create: `src/app/accounts/reports/page.tsx`

**Interfaces:**
- Consumes: `siteAccountsService.getSites`, `.getSiteTotals` (Tasks 5, 9); `crmService.getCurrentUser`.

- [ ] **Step 1: Write the page.** Redirect/empty-state if `currentUser.role !== 'admin'` (defense in depth — the nav Task 11 link is already admin-only, and `client_payments` RLS already blocks non-admin/sales_rep, but a sales_rep could still reach this URL directly and should see a clear "admin only" message, not a broken page). For admin: load every site and its totals (`Promise.all`), render a table (`src/components/ui/table.tsx`) of site name / total received / total spent / profit-loss, with a totals row summing all sites.

- [ ] **Step 2: Manual verification** — as admin, confirm the table lists every site with correct totals; as sales_rep, confirm the admin-only message appears instead.

- [ ] **Step 3: Commit**

```bash
git add src/app/accounts/reports/page.tsx
git commit -m "feat: add admin-only cross-site accounts report"
```

---

## Task 18: Site Accounts link from `/accounts` to Reports

**Files:**
- Modify: `src/app/accounts/page.tsx`

**Interfaces:**
- None new — this closes out Task 11 Step 3's reference to a report link that didn't exist until Task 17.

- [ ] **Step 1: Confirm/add the "View Overall Report" `Link` to `/accounts/reports`** added in Task 11 now resolves (Task 17 created the route). If Task 11 already added it, this task is just the verification below; if it was deferred, add it now.

- [ ] **Step 2: Manual verification** — click through from `/accounts` to `/accounts/reports` as admin.

- [ ] **Step 3: Commit** (only if a change was needed)

```bash
git add src/app/accounts/page.tsx
git commit -m "feat: link accounts overview to overall report"
```

---

## Task 19: Historical data import

**Files:**
- Create: `scripts/import-site-accounts/parse.ts` (reads the three workbooks, writes a review CSV)
- Create: `scripts/import-site-accounts/insert.ts` (reads the reviewed CSV, inserts via Supabase service role, reconciles)
- Test: `src/lib/site-accounts-calc.test.ts` (extend — see Step 1)

**Interfaces:**
- Consumes: `parseDateOrRange` (Task 1); `createAdminClient` from `@/lib/supabase/admin` (existing, used identically to `src/app/api/admin/employees/route.ts`).
- Produces: a one-off CSV workflow — not consumed by any other task.

- [ ] **Step 1: Extend the Task 1 test file** with the additional `parseDateOrRange` cases this script depends on, matching real strings pulled from the three workbooks:

```ts
it('parses the source sheets\' day-range-with-month-name format', () => {
  expect(parseDateOrRange('01oct -10 oct', 2026).isoDate).toBe('2026-10-10');
});
it('parses slash-separated day ranges', () => {
  expect(parseDateOrRange('19/10--24/10', 2026).isoDate).toBe('2026-10-24');
});
```
Run `npx vitest run src/lib/site-accounts-calc.test.ts`, extend `parseDateOrRange`'s range-matching regex if either case fails, re-run to confirm PASS, then commit this small addition on its own before continuing:
```bash
git add src/lib/site-accounts-calc.test.ts src/lib/site-accounts-calc.ts
git commit -m "test: extend date parsing for import-specific range formats"
```

- [ ] **Step 2: Install the one-off dependency** (not saved to `package.json`, since this script is deleted after use per the spec): `npm install --no-save xlsx`.

- [ ] **Step 3: Write `parse.ts`.** Accept three file paths as CLI args (the three workbooks — do not hardcode the user's personal `Downloads` path; pass it at run time instead). For each sheet in each workbook, walk the rows using the structure already identified during brainstorming (each sheet is a sequence of labeled blocks — a header row like "LABOUR ATTENDANCE"/"MATERIAL"/a site name, a column-header row, data rows, a "Total"/"TOTAL" row) and for every data row with a date-like first cell: call `parseDateOrRange` on it (passing the year inferred from the nearest preceding header mentioning a month, defaulting to 2026 per the Constraints), and write one line per row to `import-review.csv` with columns `source_file, sheet, row_number, sheet_section, raw_date, parsed_guess, ambiguous, particular_or_labour_type, amount_or_count, resolved_date` (the last column left blank, for a human to fill in — pre-fill it with `parsed_guess` when `ambiguous` is `false`, leave blank when `true`).

- [ ] **Step 4: Run `parse.ts` against the three real workbooks**, producing `import-review.csv`. Hand off to a human (the user) to open it and fill in every blank `resolved_date` cell, confirming or correcting each ambiguous row — this is the human-in-the-loop step the Scope Decisions section requires; it happens outside this codebase, in a spreadsheet, before Step 5 runs.

- [ ] **Step 5: Write `insert.ts`.** Read the human-reviewed CSV. Group rows by `source_file` (one `construction_sites` row per distinct site name found across the sheets — the three workbooks' sheet/site names are already known from inspection: "Poorva Soukhyam M34", "Kameshwari", "Kowsiya Colony", "Kayarambedu Brindhavan", "Thentamizh Nagar", "Kameshwari Nagar Plot 88"). For each site, `INSERT` into `construction_sites`, then for each `sheet_section`:
  - "LABOUR ATTENDANCE" rows → one `labour_types` row per distinct worker-type column name seen for that site (using the per-site rate table embedded in the same workbook, already transcribed during brainstorming), then one `labour_attendance` row per (date, type) with a non-zero count, `amount = calcAttendanceAmount(count, rate)`.
  - "MATERIAL" rows → `material_purchases` rows (`item`/`supplier`/`amount` directly from the CSV; `quantity` stays the free-text description per the spec).
  - Misc expense rows (the "Labour Expenses"/"Site construction work Expense" sheets) → `site_expenses` rows.
  - "Client Expense"/"Contract Payment" rows from the `CLIENTCONTRACT PAYMENT` sheet → per the approved spec, these import as `client_payments` (money received), **not** as a separate contract-value concept; if a block's label is ambiguous between "money the client paid" and "money this business paid out" (several blocks in the source data use "Contract Payment" to label what is actually that period's total expense, not an inbound payment — flag any such block in the CSV review rather than guessing), exclude it from `client_payments` and leave it as a flagged row in the CSV for the human to confirm manually before a follow-up manual entry.

  After each site's inserts, compute that site's imported total for each table and compare against the sheet's own "Total"/"TOTAL" row (also captured in the CSV); if any mismatch, print it and do not proceed to the next site (per the Scope Decisions' halt-on-mismatch rule) until the operator fixes the CSV and re-runs.

- [ ] **Step 6: Run `insert.ts`** against the dev Supabase project first; review the printed reconciliation totals against the source workbooks by hand; once satisfied, run it again against production.

- [ ] **Step 7: Delete the `scripts/import-site-accounts/` directory and the `xlsx` package** (it was never added to `package.json`, so no further cleanup needed there) — the spec calls this a one-off script, not a shipped feature.

```bash
git add -A scripts/import-site-accounts
git commit -m "chore: remove one-off import script after historical data import"
```

---

## Self-Review Notes

- **Spec coverage:** every Goal (phone-friendly logging, admin/sales_rep payment visibility, admin-only consolidated report, import, role-scoped access) maps to at least one task; every Non-Goal/Anti-Goal is addressed by an explicit Scope Decision or Review Focus item rather than silently ignored.
- **Review Focus:** all five items have an owning task and either a Vitest test (fractional counts, zero-row totals, import date parsing) or an explicit manual-verification step (rate snapshot integrity, RLS site/payment scoping) — the DB-touching ones can't be Vitest tests without a much larger test-infra investment the Scope Decisions explicitly rule out.
- **Type consistency:** `SiteTotals`/`ConstructionSite`/etc. field names are defined once in Task 4 and referenced identically (not re-derived) by every later task's Interfaces block.
- **Proportion:** task bodies describe signatures, exact columns, and test assertions rather than full implementations; the two tasks with real algorithmic content (Task 1's calc module, Task 19's import) carry the most prose because they're the two places a wrong guess would corrupt money data — everything else is a thin, repetitive CRUD/UI shape intentionally left to the implementer.
