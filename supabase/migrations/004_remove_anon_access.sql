-- ==============================================================================
-- 004_remove_anon_access.sql
-- Real authentication is now live — remove the public/anon demo policies
-- added in 002_allow_anon_access.sql and 003_profiles_demo_access.sql.
-- All data access now requires an authenticated Supabase session.
-- ==============================================================================

-- Projects, Buildings & Units
DROP POLICY IF EXISTS "Allow anon read projects" ON public.projects;
DROP POLICY IF EXISTS "Allow anon read buildings" ON public.buildings;
DROP POLICY IF EXISTS "Allow anon read units" ON public.units;

-- Leads & Lead Notes
DROP POLICY IF EXISTS "Allow anon read leads" ON public.leads;
DROP POLICY IF EXISTS "Allow anon insert leads" ON public.leads;
DROP POLICY IF EXISTS "Allow anon update leads" ON public.leads;
DROP POLICY IF EXISTS "Allow anon delete leads" ON public.leads;
DROP POLICY IF EXISTS "Allow anon read lead_notes" ON public.lead_notes;
DROP POLICY IF EXISTS "Allow anon insert lead_notes" ON public.lead_notes;

-- Bookings
DROP POLICY IF EXISTS "Allow anon read bookings" ON public.bookings;
DROP POLICY IF EXISTS "Allow anon insert bookings" ON public.bookings;

-- Profiles
DROP POLICY IF EXISTS "Allow anon read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow anon update profiles" ON public.profiles;

-- Concurrency RPC: only authenticated sessions may call it now
REVOKE EXECUTE ON FUNCTION public.book_property_unit(UUID, UUID, UUID, NUMERIC, TEXT) FROM anon;
