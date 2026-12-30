# Switching to the new Supabase API keys

Moves this project from the legacy `anon` / `service_role` keys to the
publishable / secret keys, then turns the legacy keys off.

The code already supports the new keys. What remains is the live setup below.
**Follow the order**: deploying before step 1 makes the external booking sync
fail with 403.

Never paste a secret key (`sb_secret_...`) into this repo, a chat, or any
variable starting with `VITE_`.

## 1. Put the secret key in Vault

1. Supabase dashboard > **Settings > API Keys**: copy the `default` secret key.
2. In the **SQL Editor**, run this with the real key, and don't save the query:

   ```sql
   select vault.update_secret(
     (select id from vault.secrets where name = 'sync_service_role_key'),
     'PASTE_KEY_HERE'
   );
   ```

3. Check it without showing the key. This should return `true`:

   ```sql
   select decrypted_secret like 'sb_secret_%'
   from vault.decrypted_secrets
   where name = 'sync_service_role_key';
   ```

## 2. Deploy the edge functions

```bash
pnpm exec supabase functions deploy sync-external-bookings ical get-live-availability send-booking-confirmation send-welcome-email --use-api
```

```bash
pnpm exec supabase functions deploy extract-id-data --no-verify-jwt --use-api
```

## 3. Apply the trigger and cron migration

Don't use `supabase db push`: the local and live migration histories differ, so
it would try to run old migrations too. Apply this one file and record it:

```bash
pnpm exec supabase db query --linked -f supabase/migrations/20261230140000_send_sync_key_as_apikey.sql
```

```bash
pnpm exec supabase migration repair --status applied 20261230140000
```

## 4. Check the sync

The job runs every 30 minutes, and also when a booking is added, deleted or
changes status. After the next run, the newest row should have status 200:

```sql
select status_code, left(content, 100), created
from net._http_response
order by created desc
limit 5;
```

A 403 means the Vault key is not one of the project's current secret keys.
Repeat step 1.

## 5. Switch the frontends

1. In Vercel, set `VITE_SUPABASE_ANON_KEY` to the **publishable** key
   (`sb_publishable_...`) and redeploy. Update the local `.env` too.
2. Do the same for the public website and anything else using this project.
3. Check that login, bookings, the calendar, an ID scan and a booking email
   all work, and that the public website still loads.

## 6. Turn off the legacy keys

Only when everything above works:

1. Dashboard > **Settings > API Keys**: deactivate the legacy keys. This can be
   undone, so if something breaks, reactivate them and find what still uses them.
2. Move to JWT signing keys and revoke the legacy JWT secret, following
   [Supabase's guide](https://supabase.com/docs/guides/auth/signing-keys).
   Until this is done, the old keys can still be accepted.

See also: [Rotate a leaked API key](https://supabase.com/docs/guides/security/rotate-leaked-api-keys).
