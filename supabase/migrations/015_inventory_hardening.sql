-- ==============================================================================
-- 015: Inventory hardening
--
-- 1. Unit types: allow 'Plot' and 'Resale'. The app has offered them for the
--    Plots, Commercial and Resale tabs since 009, but 009_extend_unit_types.sql
--    was committed empty, so the original CHECK (seven flat/villa types only)
--    still rejects those units.
-- 2. Bookings: drop the "any authenticated user may INSERT" policy. Every
--    booking must go through public.book_property_unit() (SECURITY DEFINER,
--    so it does not need this policy), which locks the unit, marks it Booked
--    and moves the lead to Booked in one transaction. A direct INSERT skipped
--    all of that and left the unit showing Available.
--
-- Apply by hand in the Supabase SQL editor. Safe to run more than once.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. units.type: replace whatever CHECK constraint currently guards the column
--    (looked up by definition, in case it was renamed or changed by hand).
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_constraint TEXT;
BEGIN
    FOR v_constraint IN
        SELECT con.conname
        FROM pg_constraint con
        WHERE con.conrelid = 'public.units'::regclass
          AND con.contype = 'c'
          AND pg_get_constraintdef(con.oid) ILIKE '%type%'
          AND pg_get_constraintdef(con.oid) NOT ILIKE '%status%'
    LOOP
        EXECUTE format('ALTER TABLE public.units DROP CONSTRAINT %I', v_constraint);
    END LOOP;
END
$$;

ALTER TABLE public.units
    ADD CONSTRAINT units_type_check
    CHECK (type IN ('1BHK', '2BHK', '3BHK', '4BHK', 'Penthouse', 'Studio', 'Villa', 'Plot', 'Resale'));

-- ------------------------------------------------------------------------------
-- 2. bookings: no direct inserts; book_property_unit() is the only way in.
--    Reads (all authenticated) and admin updates are unchanged.
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Allow authenticated insert bookings" ON public.bookings;
