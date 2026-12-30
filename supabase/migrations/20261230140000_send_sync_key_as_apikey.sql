-- New sb_secret_ keys are sent as "apikey", not as a Bearer token.
-- Order matters:
--   1. Put the new secret key in the Vault secret "sync_service_role_key"
--   2. Deploy sync-external-bookings (it rejects the legacy key)
--   3. Apply this migration
BEGIN;

CREATE OR REPLACE FUNCTION public.on_booking_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  PERFORM
    net.http_post(
      url := 'https://kckngulhvwryekywvutn.supabase.co/functions/v1/sync-external-bookings',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', (
          SELECT decrypted_secret FROM vault.decrypted_secrets
          WHERE name = 'sync_service_role_key'
        )
      ),
      -- Send the booking_id so only the rooms in that booking are synced
      body := jsonb_build_object(
        'booking_id', NEW.id,
        'triggered_by', 'webhook'
      )
    );
  RETURN NEW;
END;
$function$;

SELECT cron.schedule(
  'sync-external-bookings-cron',
  '*/30 * * * *',
  $job$
  SELECT
    net.http_post(
      url := 'https://kckngulhvwryekywvutn.supabase.co/functions/v1/sync-external-bookings',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', (
          SELECT decrypted_secret FROM vault.decrypted_secrets
          WHERE name = 'sync_service_role_key'
        )
      )
    )
  $job$
);

COMMIT;
