-- ==============================================================================
-- 017: Sales reps manage inventory and Site Finance like admins
--
-- Sales reps get the same write rights as admins on:
--   - Inventory: projects, buildings (towers / blocks / phases), units.
--   - Site Finance: sites (create, edit, delete), labour types, supervisor
--     assignments, and every ledger entry (edit or delete anyone's
--     attendance, material, expense and payment rows).
-- Unchanged: site supervisors still add entries only on their assigned sites
-- and edit only their own; they never delete. Bookings, leads, reports and
-- team management are not touched here.
--
-- Uses public.is_admin() (001) and public.is_sales_rep() (011).
-- Apply by hand in the Supabase SQL editor. Safe to run more than once.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Inventory
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Allow admin manage projects" ON public.projects;
DROP POLICY IF EXISTS "Admins and sales reps manage projects" ON public.projects;
CREATE POLICY "Admins and sales reps manage projects" ON public.projects
    FOR ALL TO authenticated
    USING (public.is_admin() OR public.is_sales_rep())
    WITH CHECK (public.is_admin() OR public.is_sales_rep());

DROP POLICY IF EXISTS "Allow admin manage buildings" ON public.buildings;
DROP POLICY IF EXISTS "Admins and sales reps manage buildings" ON public.buildings;
CREATE POLICY "Admins and sales reps manage buildings" ON public.buildings
    FOR ALL TO authenticated
    USING (public.is_admin() OR public.is_sales_rep())
    WITH CHECK (public.is_admin() OR public.is_sales_rep());

DROP POLICY IF EXISTS "Allow admin manage units" ON public.units;
DROP POLICY IF EXISTS "Admins and sales reps manage units" ON public.units;
CREATE POLICY "Admins and sales reps manage units" ON public.units
    FOR ALL TO authenticated
    USING (public.is_admin() OR public.is_sales_rep())
    WITH CHECK (public.is_admin() OR public.is_sales_rep());

-- ------------------------------------------------------------------------------
-- 2. Sites and labour types
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Allow admin manage sites" ON public.construction_sites;
DROP POLICY IF EXISTS "Admins and sales reps manage sites" ON public.construction_sites;
CREATE POLICY "Admins and sales reps manage sites" ON public.construction_sites
    FOR ALL TO authenticated
    USING (public.is_admin() OR public.is_sales_rep())
    WITH CHECK (public.is_admin() OR public.is_sales_rep());

DROP POLICY IF EXISTS "Allow admin manage labour_types" ON public.labour_types;
DROP POLICY IF EXISTS "Admins and sales reps manage labour_types" ON public.labour_types;
CREATE POLICY "Admins and sales reps manage labour_types" ON public.labour_types
    FOR ALL TO authenticated
    USING (public.is_admin() OR public.is_sales_rep())
    WITH CHECK (public.is_admin() OR public.is_sales_rep());

-- ------------------------------------------------------------------------------
-- 3. Supervisor assignments: reps see and change who is assigned to a site.
--    Supervisors still read only their own rows.
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Allow read own assignments" ON public.site_assignments;
DROP POLICY IF EXISTS "Read own or managed assignments" ON public.site_assignments;
CREATE POLICY "Read own or managed assignments" ON public.site_assignments
    FOR SELECT TO authenticated
    USING (user_id = auth.uid() OR public.is_admin() OR public.is_sales_rep());

DROP POLICY IF EXISTS "Allow admin manage assignments" ON public.site_assignments;
DROP POLICY IF EXISTS "Admins and sales reps manage assignments" ON public.site_assignments;
CREATE POLICY "Admins and sales reps manage assignments" ON public.site_assignments
    FOR ALL TO authenticated
    USING (public.is_admin() OR public.is_sales_rep())
    WITH CHECK (public.is_admin() OR public.is_sales_rep());

-- ------------------------------------------------------------------------------
-- 4. Ledger entries: reps edit and delete any entry; supervisors keep editing
--    only their own rows on sites they are assigned to.
-- ------------------------------------------------------------------------------

-- labour_attendance
DROP POLICY IF EXISTS "Allow owner-or-admin update attendance" ON public.labour_attendance;
DROP POLICY IF EXISTS "Managers or owner update attendance" ON public.labour_attendance;
CREATE POLICY "Managers or owner update attendance" ON public.labour_attendance
    FOR UPDATE TO authenticated
    USING (
        public.is_admin() OR public.is_sales_rep()
        OR (entered_by = auth.uid() AND public.is_assigned_to_site(site_id))
    )
    WITH CHECK (
        public.is_admin() OR public.is_sales_rep()
        OR (entered_by = auth.uid() AND public.is_assigned_to_site(site_id))
    );

DROP POLICY IF EXISTS "Allow admin delete attendance" ON public.labour_attendance;
DROP POLICY IF EXISTS "Admins and sales reps delete attendance" ON public.labour_attendance;
CREATE POLICY "Admins and sales reps delete attendance" ON public.labour_attendance
    FOR DELETE TO authenticated
    USING (public.is_admin() OR public.is_sales_rep());

-- material_purchases
DROP POLICY IF EXISTS "Allow owner-or-admin update materials" ON public.material_purchases;
DROP POLICY IF EXISTS "Managers or owner update materials" ON public.material_purchases;
CREATE POLICY "Managers or owner update materials" ON public.material_purchases
    FOR UPDATE TO authenticated
    USING (
        public.is_admin() OR public.is_sales_rep()
        OR (entered_by = auth.uid() AND public.is_assigned_to_site(site_id))
    )
    WITH CHECK (
        public.is_admin() OR public.is_sales_rep()
        OR (entered_by = auth.uid() AND public.is_assigned_to_site(site_id))
    );

DROP POLICY IF EXISTS "Allow admin delete materials" ON public.material_purchases;
DROP POLICY IF EXISTS "Admins and sales reps delete materials" ON public.material_purchases;
CREATE POLICY "Admins and sales reps delete materials" ON public.material_purchases
    FOR DELETE TO authenticated
    USING (public.is_admin() OR public.is_sales_rep());

-- site_expenses
DROP POLICY IF EXISTS "Allow owner-or-admin update expenses" ON public.site_expenses;
DROP POLICY IF EXISTS "Managers or owner update expenses" ON public.site_expenses;
CREATE POLICY "Managers or owner update expenses" ON public.site_expenses
    FOR UPDATE TO authenticated
    USING (
        public.is_admin() OR public.is_sales_rep()
        OR (entered_by = auth.uid() AND public.is_assigned_to_site(site_id))
    )
    WITH CHECK (
        public.is_admin() OR public.is_sales_rep()
        OR (entered_by = auth.uid() AND public.is_assigned_to_site(site_id))
    );

DROP POLICY IF EXISTS "Allow admin delete expenses" ON public.site_expenses;
DROP POLICY IF EXISTS "Admins and sales reps delete expenses" ON public.site_expenses;
CREATE POLICY "Admins and sales reps delete expenses" ON public.site_expenses
    FOR DELETE TO authenticated
    USING (public.is_admin() OR public.is_sales_rep());

-- client_payments (admins and sales reps only; supervisors have no access)
DROP POLICY IF EXISTS "Allow owner-or-admin update payments" ON public.client_payments;
DROP POLICY IF EXISTS "Admins and sales reps update payments" ON public.client_payments;
CREATE POLICY "Admins and sales reps update payments" ON public.client_payments
    FOR UPDATE TO authenticated
    USING (public.is_admin() OR public.is_sales_rep())
    WITH CHECK (public.is_admin() OR public.is_sales_rep());

DROP POLICY IF EXISTS "Allow admin delete payments" ON public.client_payments;
DROP POLICY IF EXISTS "Admins and sales reps delete payments" ON public.client_payments;
CREATE POLICY "Admins and sales reps delete payments" ON public.client_payments
    FOR DELETE TO authenticated
    USING (public.is_admin() OR public.is_sales_rep());
