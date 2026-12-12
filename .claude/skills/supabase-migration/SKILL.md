---
name: supabase-migration
description: How to write a new Supabase migration for this repo. Use when adding tables, RLS policies, or SQL functions.
---
1. Name the file with the next number in `supabase/migrations/` (e.g. `013_<name>.sql`).
2. Every table: `ENABLE ROW LEVEL SECURITY` plus explicit policies; never `USING (true)` / `WITH CHECK (true)` for writes.
3. SECURITY DEFINER functions: `SET search_path = public`, check `auth.uid()` (and role where needed),
   then `REVOKE EXECUTE ... FROM PUBLIC, anon;` and `GRANT EXECUTE ... TO authenticated;`.
4. Roles come from `public.profiles` via `public.is_admin()` / `public.is_sales_rep()`, never from user metadata.
5. If the app reads or writes the new data, update `src/lib/crm-service.ts` (and its mock fallback) to match.
6. Migrations are applied by hand in the Supabase SQL editor; say so when you hand the change over.
