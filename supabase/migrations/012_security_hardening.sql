-- ==============================================================================
-- 012_security_hardening.sql
-- Closes two critical holes:
--
-- 1. Self-assigned roles at signup. handle_new_user() copied
--    raw_user_meta_data->>'role' into profiles.role. That metadata is chosen by
--    whoever calls auth.signUp() with the public key, so anyone could sign up
--    as 'admin'. New users now always start as 'sales_rep'; only an admin
--    (via the service-role API route or an admin session) can change a role.
--
-- 2. Booking RPCs callable by anyone. book_property_unit and
--    cancel_property_booking are SECURITY DEFINER (they bypass RLS) and kept
--    Postgres's default EXECUTE grant to PUBLIC, so the anon key alone could
--    book or cancel units. They also trusted a caller-supplied user id.
--    Now: EXECUTE is limited to authenticated users, the acting user is always
--    auth.uid(), and only an admin or the booking's own author may cancel.
--
-- The p_booked_by / p_cancelled_by parameters are kept (and ignored) so the
-- existing client calls keep working without a signature change.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Signup trigger: never trust client-supplied role metadata
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        'sales_rep'
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, profiles.full_name);
    RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. book_property_unit: authenticated only, acting user = auth.uid()
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.book_property_unit(
    p_lead_id UUID,
    p_unit_id UUID,
    p_booked_by UUID,          -- ignored; kept for client compatibility
    p_amount NUMERIC,
    p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_unit_status TEXT;
    v_unit_number TEXT;
    v_booking_id UUID;
    v_lead_name TEXT;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'NOT_AUTHENTICATED: You must be signed in to book a unit'
            USING ERRCODE = '42501';
    END IF;

    -- Pessimistically lock the unit row to prevent concurrent bookings
    SELECT status, unit_number INTO v_unit_status, v_unit_number
    FROM public.units
    WHERE id = p_unit_id
    FOR UPDATE;

    IF v_unit_status IS NULL THEN
        RAISE EXCEPTION 'Unit does not exist';
    END IF;

    IF v_unit_status <> 'Available' THEN
        RAISE EXCEPTION 'UNIT_ALREADY_BOOKED: Unit % is already reserved or booked by another transaction', v_unit_number;
    END IF;

    SELECT (first_name || ' ' || last_name) INTO v_lead_name
    FROM public.leads
    WHERE id = p_lead_id;

    IF v_lead_name IS NULL THEN
        RAISE EXCEPTION 'Lead does not exist';
    END IF;

    UPDATE public.units
    SET status = 'Booked', updated_at = NOW()
    WHERE id = p_unit_id;

    INSERT INTO public.bookings (lead_id, unit_id, booked_by, booking_amount, status, notes)
    VALUES (p_lead_id, p_unit_id, v_user_id, p_amount, 'Confirmed', p_notes)
    RETURNING id INTO v_booking_id;

    UPDATE public.leads
    SET stage = 'Booked', updated_at = NOW()
    WHERE id = p_lead_id;

    INSERT INTO public.lead_notes (lead_id, author_id, note, is_completed)
    VALUES (
        p_lead_id,
        v_user_id,
        'Property Unit ' || v_unit_number || ' successfully booked with token amount of $' || p_amount::TEXT || '. Booking ID: ' || v_booking_id::TEXT,
        TRUE
    );

    RETURN jsonb_build_object(
        'success', true,
        'booking_id', v_booking_id,
        'unit_number', v_unit_number,
        'lead_name', v_lead_name,
        'message', 'Unit successfully booked and locked.'
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. cancel_property_booking: authenticated only; admin or the booking's author
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_property_booking(
    p_booking_id UUID,
    p_cancelled_by UUID DEFAULT NULL,   -- ignored; kept for client compatibility
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_status TEXT;
    v_unit_id UUID;
    v_lead_id UUID;
    v_booked_by UUID;
    v_unit_number TEXT;
    v_remaining INT;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'NOT_AUTHENTICATED: You must be signed in to cancel a booking'
            USING ERRCODE = '42501';
    END IF;

    -- Lock the booking row so two cancellations cannot race each other
    SELECT status, unit_id, lead_id, booked_by
    INTO v_status, v_unit_id, v_lead_id, v_booked_by
    FROM public.bookings
    WHERE id = p_booking_id
    FOR UPDATE;

    IF v_status IS NULL THEN
        RAISE EXCEPTION 'Booking does not exist';
    END IF;

    IF NOT (public.is_admin() OR v_booked_by = v_user_id) THEN
        RAISE EXCEPTION 'NOT_AUTHORIZED: Only an admin or the agent who made this booking can cancel it'
            USING ERRCODE = '42501';
    END IF;

    IF v_status = 'Cancelled' THEN
        RETURN jsonb_build_object('success', true, 'already_cancelled', true);
    END IF;

    SELECT unit_number INTO v_unit_number FROM public.units WHERE id = v_unit_id;

    UPDATE public.bookings
    SET status = 'Cancelled', updated_at = NOW()
    WHERE id = p_booking_id;

    SELECT COUNT(*) INTO v_remaining
    FROM public.bookings
    WHERE unit_id = v_unit_id AND status = 'Confirmed';

    IF v_remaining = 0 THEN
        UPDATE public.units
        SET status = 'Available', updated_at = NOW()
        WHERE id = v_unit_id;
    END IF;

    SELECT COUNT(*) INTO v_remaining
    FROM public.bookings
    WHERE lead_id = v_lead_id AND status = 'Confirmed';

    IF v_remaining = 0 THEN
        UPDATE public.leads
        SET stage = 'Negotiation', updated_at = NOW()
        WHERE id = v_lead_id AND stage = 'Booked';
    END IF;

    INSERT INTO public.lead_notes (lead_id, author_id, note, activity_type, is_completed)
    VALUES (
        v_lead_id,
        v_user_id,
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

-- ------------------------------------------------------------------------------
-- 4. EXECUTE grants: remove the implicit PUBLIC grant (which anon inherits)
-- ------------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.book_property_unit(UUID, UUID, UUID, NUMERIC, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.cancel_property_booking(UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.book_property_unit(UUID, UUID, UUID, NUMERIC, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_property_booking(UUID, UUID, TEXT) TO authenticated, service_role;
