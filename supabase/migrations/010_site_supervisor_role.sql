-- ==============================================================================
-- Migration: 010_site_supervisor_role.sql
-- Adds the 'site_supervisor' role to profiles.role.
-- ==============================================================================

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('admin', 'sales_rep', 'site_supervisor'));
