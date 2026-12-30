BEGIN;

-- The booking trigger and the 30-minute sync job both had the service role key
-- hard-coded. They now read it from the Vault secret "sync_service_role_key".

-- Copy the key out of the existing trigger function, so it never appears here.
-- On a fresh database there is nothing to copy: create the secret by hand with
--   select vault.create_secret('<key>', 'sync_service_role_key');
DO $$
DECLARE
  current_key text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'sync_service_role_key') THEN
    SELECT substring(prosrc FROM 'Bearer (eyJ[A-Za-z0-9_.-]+)') INTO current_key
    FROM pg_proc
    WHERE oid = to_regprocedure('public.on_booking_change()');

    IF current_key IS NOT NULL THEN
      PERFORM vault.create_secret(
        current_key,
        'sync_service_role_key',
        'Used by on_booking_change and sync-external-bookings-cron'
      );
    END IF;
  END IF;
END;
$$;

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
        'Authorization', 'Bearer ' || (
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

-- Same job name, so this replaces the existing job
SELECT cron.schedule(
  'sync-external-bookings-cron',
  '*/30 * * * *',
  $job$
  SELECT
    net.http_post(
      url := 'https://kckngulhvwryekywvutn.supabase.co/functions/v1/sync-external-bookings',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (
          SELECT decrypted_secret FROM vault.decrypted_secrets
          WHERE name = 'sync_service_role_key'
        )
      )
    )
  $job$
);

COMMIT;
