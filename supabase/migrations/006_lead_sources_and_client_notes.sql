-- ==============================================================================
-- 006_lead_sources_and_client_notes.sql
-- 1. Adds a free-text "Client Notes" field captured while creating a lead.
-- 2. Replaces the old lead-source list with the current marketing channels.
--
-- NOTE: the old CHECK constraint must be dropped BEFORE the rows are mapped,
-- otherwise updating 'Social Media' -> 'Instagram' fails with 23514.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. LEADS: client notes captured from the "Add New Lead" form
-- ------------------------------------------------------------------------------
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS client_notes TEXT;

-- ------------------------------------------------------------------------------
-- 2. LEADS: new source list (99acres, NoBroker, Instagram, YouTube, Facebook, Website)
-- ------------------------------------------------------------------------------
-- Drop the old constraint first so the remapping below is allowed.
ALTER TABLE public.leads
  DROP CONSTRAINT IF EXISTS leads_source_check;

-- Existing rows are mapped onto the closest new channel. Anything unexpected
-- falls back to 'Website' so the new constraint can never fail.
UPDATE public.leads
SET source = CASE
  WHEN source = 'Social Media' THEN 'Instagram'
  WHEN source = 'Real Estate Portal' THEN '99acres'
  WHEN source IN ('Walk-in', 'Referral', 'Cold Call') THEN 'Website'
  WHEN source IN ('99acres', 'NoBroker', 'Instagram', 'YouTube', 'Facebook', 'Website') THEN source
  ELSE 'Website'
END;

ALTER TABLE public.leads
  ADD CONSTRAINT leads_source_check
  CHECK (source IN ('99acres', 'NoBroker', 'Instagram', 'YouTube', 'Facebook', 'Website'));

ALTER TABLE public.leads
  ALTER COLUMN source SET DEFAULT 'Website';

COMMIT;
