-- Run price-sync automatically twice a month: the 1st and 15th at 08:00
-- Philippine time (00:00 UTC). Each run picks up whatever is new from DA
-- Bantay Presyo (daily), PSA (monthly) and DOE (weekly).
--
-- BEFORE running this file, store a secret API key (sb_secret_...) in Vault
-- under the name 'price_sync_key' - in the SQL Editor, once:
--   select vault.create_secret('sb_secret_...', 'price_sync_key');
-- The key is read from Vault at run time, so it never appears in cron.job.
-- To rotate it: select vault.update_secret(
--   (select id from vault.secrets where name = 'price_sync_key'), 'sb_secret_NEW');

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Re-running replaces the job instead of adding a second one.
select cron.unschedule('price-sync-twice-monthly')
where exists (select 1 from cron.job where jobname = 'price-sync-twice-monthly');

select cron.schedule(
  'price-sync-twice-monthly',
  '0 0 1,15 * *',
  $$
  select net.http_post(
    url := 'https://aujrkuagobrmdmqhnmfj.supabase.co/functions/v1/price-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'price_sync_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);
