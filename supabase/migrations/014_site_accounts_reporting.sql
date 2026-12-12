-- ==============================================================================
-- 014_site_accounts_reporting.sql
-- Reporting helpers for the redesigned Site Accounts screens. Everything here
-- runs with the caller's permissions (security invoker), so the RLS policies
-- from 011 still decide what each role can see: a site_supervisor gets
-- received = 0 because client_payments is hidden from them.
--
-- 1. site_totals view gains last_entry_date (site list "Last entry" column).
-- 2. site_totals_between(from, to): per-site totals for a date range
--    (overall report periods).
-- 3. site_spend_by_week(site, from, to): weekly spend per category
--    (site page chart). Weeks start on Monday (date_trunc('week')).
-- Requires 013_site_totals_view.sql.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. site_totals + last_entry_date (new column appended, so CREATE OR REPLACE
--    keeps existing columns and grants)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.site_totals
WITH (security_invoker = true) AS
SELECT
    s.id AS site_id,
    COALESCE((SELECT SUM(a.amount) FROM public.labour_attendance  a WHERE a.site_id = s.id), 0) AS total_labour,
    COALESCE((SELECT SUM(m.amount) FROM public.material_purchases m WHERE m.site_id = s.id), 0) AS total_material,
    COALESCE((SELECT SUM(e.amount) FROM public.site_expenses      e WHERE e.site_id = s.id), 0) AS total_expenses,
    COALESCE((SELECT SUM(p.amount) FROM public.client_payments    p WHERE p.site_id = s.id), 0) AS total_received,
    GREATEST(
        (SELECT MAX(a.work_date)     FROM public.labour_attendance  a WHERE a.site_id = s.id),
        (SELECT MAX(m.purchase_date) FROM public.material_purchases m WHERE m.site_id = s.id),
        (SELECT MAX(e.expense_date)  FROM public.site_expenses      e WHERE e.site_id = s.id),
        (SELECT MAX(p.payment_date)  FROM public.client_payments    p WHERE p.site_id = s.id)
    ) AS last_entry_date
FROM public.construction_sites s;

REVOKE ALL ON public.site_totals FROM PUBLIC, anon;
GRANT SELECT ON public.site_totals TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 2. Per-site totals for a date range (inclusive)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.site_totals_between(p_from DATE, p_to DATE)
RETURNS TABLE (
    site_id UUID,
    total_labour NUMERIC,
    total_material NUMERIC,
    total_expenses NUMERIC,
    total_received NUMERIC
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
    SELECT
        s.id,
        COALESCE((SELECT SUM(a.amount) FROM public.labour_attendance  a WHERE a.site_id = s.id AND a.work_date     BETWEEN p_from AND p_to), 0),
        COALESCE((SELECT SUM(m.amount) FROM public.material_purchases m WHERE m.site_id = s.id AND m.purchase_date BETWEEN p_from AND p_to), 0),
        COALESCE((SELECT SUM(e.amount) FROM public.site_expenses      e WHERE e.site_id = s.id AND e.expense_date  BETWEEN p_from AND p_to), 0),
        COALESCE((SELECT SUM(p.amount) FROM public.client_payments    p WHERE p.site_id = s.id AND p.payment_date  BETWEEN p_from AND p_to), 0)
    FROM public.construction_sites s;
$$;

-- ------------------------------------------------------------------------------
-- 3. Weekly spend for one site (weeks with no entries are omitted; the app
--    fills the gaps)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.site_spend_by_week(p_site_id UUID, p_from DATE, p_to DATE)
RETURNS TABLE (
    week_start DATE,
    labour NUMERIC,
    material NUMERIC,
    expenses NUMERIC
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
    WITH entries AS (
        SELECT a.work_date AS d, a.amount AS l, 0::NUMERIC AS m, 0::NUMERIC AS e
          FROM public.labour_attendance a
         WHERE a.site_id = p_site_id AND a.work_date BETWEEN p_from AND p_to
        UNION ALL
        SELECT mp.purchase_date, 0, mp.amount, 0
          FROM public.material_purchases mp
         WHERE mp.site_id = p_site_id AND mp.purchase_date BETWEEN p_from AND p_to
        UNION ALL
        SELECT se.expense_date, 0, 0, se.amount
          FROM public.site_expenses se
         WHERE se.site_id = p_site_id AND se.expense_date BETWEEN p_from AND p_to
    )
    SELECT date_trunc('week', entries.d)::DATE, SUM(entries.l), SUM(entries.m), SUM(entries.e)
      FROM entries
     GROUP BY 1
     ORDER BY 1;
$$;

REVOKE ALL ON FUNCTION public.site_totals_between(DATE, DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.site_spend_by_week(UUID, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.site_totals_between(DATE, DATE) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.site_spend_by_week(UUID, DATE, DATE) TO authenticated, service_role;
