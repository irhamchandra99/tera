-- Tighten EXECUTE on SECURITY DEFINER trigger functions (review of 0002 and 0003).
--
-- Every SECURITY DEFINER function already sets search_path = '' and uses schema-qualified
-- names (public.*, auth.uid()). What was missing: the two audit trigger functions kept the
-- default EXECUTE grant to PUBLIC, and Supabase's default privileges also granted it to anon,
-- authenticated, and service_role. They run only as triggers, and PostgreSQL checks EXECUTE on
-- a trigger function when the trigger is created, not when it fires, so no role needs it.
--
-- Left as they are, on purpose:
-- - tera_owns_business: authenticated needs EXECUTE because RLS policies call it.
-- - tera_assert_period_writable: authenticated needs EXECUTE because the SECURITY INVOKER
--   trigger tera_transactions_guard calls it as the client.
-- Both already have EXECUTE revoked from PUBLIC and anon (0003).

revoke execute on function public.tera_audit_transactions() from public, anon, authenticated, service_role;
revoke execute on function public.tera_audit_share_tokens() from public, anon, authenticated, service_role;
