-- ==============================================================================
-- 008_cancel_booking.sql
-- Lets a mistaken booking be cancelled: the booking is marked 'Cancelled',
-- the unit goes back to 'Available', and the lead returns to 'Negotiation'
-- (only when it has no other confirmed booking).
--
-- The partial unique index idx_unique_confirmed_unit_booking only covers
-- status = 'Confirmed', so a cancelled row never blocks re-booking the unit.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.cancel_property_booking(
    p_booking_id UUID,
    p_cancelled_by UUID DEFAULT NULL,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_status TEXT;
    v_unit_id UUID;
    v_lead_id UUID;
    v_unit_number TEXT;
    v_remaining INT;
BEGIN
    -- Lock the booking row so two cancellations cannot race each other
    SELECT status, unit_id, lead_id
    INTO v_status, v_unit_id, v_lead_id
    FROM public.bookings
    WHERE id = p_booking_id
    FOR UPDATE;

    IF v_status IS NULL THEN
        RAISE EXCEPTION 'Booking does not exist';
    END IF;

    IF v_status = 'Cancelled' THEN
        RETURN jsonb_build_object('success', true, 'already_cancelled', true);
    END IF;

    SELECT unit_number INTO v_unit_number FROM public.units WHERE id = v_unit_id;

    -- 1. Cancel the booking
    UPDATE public.bookings
    SET status = 'Cancelled', updated_at = NOW()
    WHERE id = p_booking_id;

    -- 2. Release the unit when no other confirmed booking holds it
    SELECT COUNT(*) INTO v_remaining
    FROM public.bookings
    WHERE unit_id = v_unit_id AND status = 'Confirmed';

    IF v_remaining = 0 THEN
        UPDATE public.units
        SET status = 'Available', updated_at = NOW()
        WHERE id = v_unit_id;
    END IF;

    -- 3. Move the lead back into the pipeline when nothing else is confirmed
    SELECT COUNT(*) INTO v_remaining
    FROM public.bookings
    WHERE lead_id = v_lead_id AND status = 'Confirmed';

    IF v_remaining = 0 THEN
        UPDATE public.leads
        SET stage = 'Negotiation', updated_at = NOW()
        WHERE id = v_lead_id AND stage = 'Booked';
    END IF;

    -- 4. Audit trail on the lead timeline
    INSERT INTO public.lead_notes (lead_id, author_id, note, activity_type, is_completed)
    VALUES (
        v_lead_id,
        p_cancelled_by,
        'Booking for unit ' || COALESCE(v_unit_number, '') ||
        ' was cancelled and released back to available inventory.' ||
        CASE
            WHEN p_reason IS NOT NULL AND length(trim(p_reason)) > 0
                THEN ' Reason: ' || p_reason
            ELSE ''
        END,
        'Status Change',
        TRUE
    );

    RETURN jsonb_build_object(
        'success', true,
        'unit_id', v_unit_id,
        'lead_id', v_lead_id,
        'unit_number', v_unit_number
    );
END;
$$;
