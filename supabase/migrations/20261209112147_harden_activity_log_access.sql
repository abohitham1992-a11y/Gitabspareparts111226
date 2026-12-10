/*
# Restrict activity_log writes and revoke trigger function EXECUTE

1. Purpose
- Hardens the notifications feature flagged by the security advisor:
  a) The trigger helper functions (log_spare_part_movement, log_purchase_order_movement)
     are SECURITY DEFINER and were callable by anyone through the RPC API. Triggers fire
     automatically, so no client ever needs to call them directly -> revoke EXECUTE from
     PUBLIC, anon and authenticated.
  b) The activity_log UPDATE/DELETE policies were USING (true). The feed is append-only
     from the client: entries are only inserted (by triggers or the session login log).
     UPDATE is revoked at grant level and the UPDATE/DELETE policies are removed.

2. Affected objects
- REVOKE EXECUTE on public.log_spare_part_movement() and public.log_purchase_order_movement().
- DROP policies activity_log_update and activity_log_delete on public.activity_log.
- REVOKE UPDATE, DELETE ON public.activity_log FROM anon, authenticated.
  (SELECT and INSERT grants remain: the app reads the feed and logs sign-ins.)

3. Notes
- Triggers still work: they run as the function owner and do not rely on table grants
  of the calling role beyond the INSERT the trigger performs as owner.
- Idempotent: drops use IF EXISTS, revokes are safe to re-run.
*/

REVOKE EXECUTE ON FUNCTION public.log_spare_part_movement() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_purchase_order_movement() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "activity_log_update" ON public.activity_log;
DROP POLICY IF EXISTS "activity_log_delete" ON public.activity_log;

REVOKE UPDATE, DELETE ON public.activity_log FROM anon, authenticated;
