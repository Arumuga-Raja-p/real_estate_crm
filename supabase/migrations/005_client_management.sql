-- ==============================================================================
-- 005_client_management.sql
-- Employee-wise client management: richer lead/activity fields needed for the
-- client table, follow-up workflow, calendar and reporting features.
-- Extends the existing leads/lead_notes tables — no new core entities.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. LEADS: company + last-contacted tracking
-- ------------------------------------------------------------------------------
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS company TEXT,
  ADD COLUMN IF NOT EXISTS last_contacted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON public.leads(assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON public.leads(created_at);

-- ------------------------------------------------------------------------------
-- 2. LEAD_NOTES: activity type, follow-up status, reschedule history
-- ------------------------------------------------------------------------------
ALTER TABLE public.lead_notes
  ADD COLUMN IF NOT EXISTS activity_type TEXT
    CHECK (activity_type IN ('Call', 'Meeting', 'Email', 'WhatsApp', 'Other', 'Status Change', 'Booking'))
    DEFAULT 'Other',
  ADD COLUMN IF NOT EXISTS follow_up_status TEXT
    CHECK (follow_up_status IN ('Pending', 'Completed', 'Rescheduled', 'Cancelled')),
  ADD COLUMN IF NOT EXISTS rescheduled_from_id UUID REFERENCES public.lead_notes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Any existing note with a follow-up date but no status yet is still pending.
UPDATE public.lead_notes
SET follow_up_status = 'Pending'
WHERE follow_up_date IS NOT NULL AND follow_up_status IS NULL AND is_completed IS NOT TRUE;

UPDATE public.lead_notes
SET follow_up_status = 'Completed'
WHERE follow_up_date IS NOT NULL AND follow_up_status IS NULL AND is_completed IS TRUE;

CREATE INDEX IF NOT EXISTS idx_lead_notes_follow_up_date ON public.lead_notes(follow_up_date);
CREATE INDEX IF NOT EXISTS idx_lead_notes_lead_id ON public.lead_notes(lead_id);
