-- ==============================================================================
-- 013_site_totals_view.sql
-- Per-site money totals computed in the database.
--
-- The app used to download every attendance/material/expense/payment row and
-- sum them in the browser. PostgREST returns at most 1,000 rows per request, so
-- totals silently undercounted once a site grew past that. This view returns
-- one row per site instead.
--
-- security_invoker = true runs the view with the caller's permissions, so the
-- existing RLS policies still apply: a site_supervisor gets total_received = 0
-- (client_payments is hidden from them) and only rows they may read are summed.
-- Requires Postgres 15+ (Supabase default).
-- ==============================================================================

CREATE OR REPLACE VIEW public.site_totals
WITH (security_invoker = true) AS
SELECT
    s.id AS site_id,
    COALESCE((SELECT SUM(a.amount) FROM public.labour_attendance  a WHERE a.site_id = s.id), 0) AS total_labour,
    COALESCE((SELECT SUM(m.amount) FROM public.material_purchases m WHERE m.site_id = s.id), 0) AS total_material,
    COALESCE((SELECT SUM(e.amount) FROM public.site_expenses      e WHERE e.site_id = s.id), 0) AS total_expenses,
    COALESCE((SELECT SUM(p.amount) FROM public.client_payments    p WHERE p.site_id = s.id), 0) AS total_received
FROM public.construction_sites s;

REVOKE ALL ON public.site_totals FROM PUBLIC, anon;
GRANT SELECT ON public.site_totals TO authenticated, service_role;
