-- ==============================================================================
-- 007_project_type.sql
-- Property type + notes support for the "Add Property" form.
--   property_type -> Apartment, Villa, Plot, Penthouse, Row House, Commercial,
--                    Studio, Farm House
--   description   -> already exists, now used for the property notes.
-- No CHECK constraint on purpose, so new types can be added from the app
-- without another migration.
-- ==============================================================================

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS property_type TEXT;

CREATE INDEX IF NOT EXISTS idx_projects_property_type ON public.projects(property_type);
