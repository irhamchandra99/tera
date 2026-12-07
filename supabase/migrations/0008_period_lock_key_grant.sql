-- Fix for 0007: the reports insert trigger tera_reports_pending_lock is SECURITY INVOKER, so
-- it runs as the inserting role. The service role (supabase-js server code) inserts reports
-- too, and needs EXECUTE on tera_period_lock_key for the trigger to work. The function only
-- turns (business_id, period) into a lock key; it reads no data.
-- authenticated and anon still have no EXECUTE: they never insert reports (no grant, 0003),
-- and tera_assert_period_writable calls the key function as its owner (SECURITY DEFINER).
grant execute on function public.tera_period_lock_key(uuid, text) to service_role;
