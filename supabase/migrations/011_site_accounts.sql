-- ==============================================================================
-- SITE ACCOUNTS MODULE
-- Migration: 011_site_accounts.sql
-- Construction-site expense/accounts tracker: sites, assignments, labour,
-- materials, expenses, and client payments, with role-based RLS.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. CONSTRUCTION SITES
-- ------------------------------------------------------------------------------
CREATE TABLE public.construction_sites (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  location TEXT,
  client_name TEXT,
  status TEXT NOT NULL CHECK (status IN ('Active', 'Completed', 'On Hold')) DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 2. SITE ASSIGNMENTS (which supervisors/users are assigned to which sites)
-- ------------------------------------------------------------------------------
CREATE TABLE public.site_assignments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  site_id UUID NOT NULL REFERENCES public.construction_sites(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(site_id, user_id)
);

-- ------------------------------------------------------------------------------
-- 3. LABOUR TYPES & ATTENDANCE
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- 4. MATERIAL PURCHASES
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- 5. SITE EXPENSES
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- 6. CLIENT PAYMENTS
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- 7. INDEXES
-- ------------------------------------------------------------------------------
CREATE INDEX idx_labour_attendance_site_date ON public.labour_attendance(site_id, work_date);
CREATE INDEX idx_material_purchases_site_date ON public.material_purchases(site_id, purchase_date);
CREATE INDEX idx_site_expenses_site_date ON public.site_expenses(site_id, expense_date);
CREATE INDEX idx_client_payments_site_date ON public.client_payments(site_id, payment_date);

-- ------------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------
ALTER TABLE public.construction_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.labour_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.labour_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_payments ENABLE ROW LEVEL SECURITY;

-- Helper function: is the current user assigned to the given site?
-- (public.is_admin() already exists from migration 001.)
CREATE OR REPLACE FUNCTION public.is_assigned_to_site(p_site_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.site_assignments
    WHERE site_id = p_site_id AND user_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Helper function: is the current user a sales_rep? Used to de-duplicate the
-- repeated role-lookup subquery across the policies below.
CREATE OR REPLACE FUNCTION public.is_sales_rep()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'sales_rep'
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
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- labour_attendance / material_purchases / site_expenses: admin + sales_rep
-- see/add everything; site_supervisor only within assigned sites; edits
-- restricted to the row's own author or admin; deletes admin-only.
CREATE POLICY "Allow site-scoped read attendance" ON public.labour_attendance
  FOR SELECT TO authenticated USING (
    public.is_admin() OR
    public.is_sales_rep() OR
    public.is_assigned_to_site(site_id)
  );
CREATE POLICY "Allow site-scoped insert attendance" ON public.labour_attendance
  FOR INSERT TO authenticated WITH CHECK (
    (entered_by = auth.uid() OR public.is_admin()) AND (
      public.is_admin() OR
      public.is_sales_rep() OR
      public.is_assigned_to_site(site_id)
    )
  );
CREATE POLICY "Allow owner-or-admin update attendance" ON public.labour_attendance
  FOR UPDATE TO authenticated USING (
    public.is_admin()
    OR (entered_by = auth.uid() AND (public.is_sales_rep() OR public.is_assigned_to_site(site_id)))
  ) WITH CHECK (
    public.is_admin()
    OR (entered_by = auth.uid() AND (public.is_sales_rep() OR public.is_assigned_to_site(site_id)))
  );
CREATE POLICY "Allow admin delete attendance" ON public.labour_attendance
  FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "Allow site-scoped read materials" ON public.material_purchases
  FOR SELECT TO authenticated USING (
    public.is_admin() OR
    public.is_sales_rep() OR
    public.is_assigned_to_site(site_id)
  );
CREATE POLICY "Allow site-scoped insert materials" ON public.material_purchases
  FOR INSERT TO authenticated WITH CHECK (
    (entered_by = auth.uid() OR public.is_admin()) AND (
      public.is_admin() OR
      public.is_sales_rep() OR
      public.is_assigned_to_site(site_id)
    )
  );
CREATE POLICY "Allow owner-or-admin update materials" ON public.material_purchases
  FOR UPDATE TO authenticated USING (
    public.is_admin()
    OR (entered_by = auth.uid() AND (public.is_sales_rep() OR public.is_assigned_to_site(site_id)))
  ) WITH CHECK (
    public.is_admin()
    OR (entered_by = auth.uid() AND (public.is_sales_rep() OR public.is_assigned_to_site(site_id)))
  );
CREATE POLICY "Allow admin delete materials" ON public.material_purchases
  FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "Allow site-scoped read expenses" ON public.site_expenses
  FOR SELECT TO authenticated USING (
    public.is_admin() OR
    public.is_sales_rep() OR
    public.is_assigned_to_site(site_id)
  );
CREATE POLICY "Allow site-scoped insert expenses" ON public.site_expenses
  FOR INSERT TO authenticated WITH CHECK (
    (entered_by = auth.uid() OR public.is_admin()) AND (
      public.is_admin() OR
      public.is_sales_rep() OR
      public.is_assigned_to_site(site_id)
    )
  );
CREATE POLICY "Allow owner-or-admin update expenses" ON public.site_expenses
  FOR UPDATE TO authenticated USING (
    public.is_admin()
    OR (entered_by = auth.uid() AND (public.is_sales_rep() OR public.is_assigned_to_site(site_id)))
  ) WITH CHECK (
    public.is_admin()
    OR (entered_by = auth.uid() AND (public.is_sales_rep() OR public.is_assigned_to_site(site_id)))
  );
CREATE POLICY "Allow admin delete expenses" ON public.site_expenses
  FOR DELETE TO authenticated USING (public.is_admin());

-- client_payments: admin + sales_rep only, full stop. No policy at all for
-- site_supervisor means default-deny.
CREATE POLICY "Allow admin/sales_rep read payments" ON public.client_payments
  FOR SELECT TO authenticated USING (
    public.is_admin() OR public.is_sales_rep()
  );
CREATE POLICY "Allow admin/sales_rep insert payments" ON public.client_payments
  FOR INSERT TO authenticated WITH CHECK (
    (entered_by = auth.uid() OR public.is_admin()) AND (public.is_admin() OR public.is_sales_rep())
  );
CREATE POLICY "Allow owner-or-admin update payments" ON public.client_payments
  FOR UPDATE TO authenticated USING (
    public.is_admin()
    OR (entered_by = auth.uid() AND public.is_sales_rep())
  ) WITH CHECK (
    public.is_admin()
    OR (entered_by = auth.uid() AND public.is_sales_rep())
  );
CREATE POLICY "Allow admin delete payments" ON public.client_payments
  FOR DELETE TO authenticated USING (public.is_admin());

-- ------------------------------------------------------------------------------
-- 9. CLOSE A PRE-EXISTING ESCALATION HOLE: profiles.role must not be
-- self-editable, or every role-gated policy above (and the ones in 001) is
-- defeated by a user updating their own role. This supersedes 001's
-- "Allow users update own profile" policy with one that forbids changing role.
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Allow users update own profile" ON public.profiles;
CREATE POLICY "Allow users update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (id = auth.uid() AND role = (SELECT role FROM public.profiles WHERE id = auth.uid()))
  );
