-- Daily schedule for the price-sync Edge Function. Run ONCE in the Supabase
-- SQL Editor, after migrations 0006-0007 and after deploying the function
-- (with --no-verify-jwt). Not a numbered migration on purpose: it needs a
-- secret that must never be committed - paste it straight into the editor.
--
-- 1) Dashboard → Database → Extensions: enable pg_cron and pg_net.
-- 2) Store the project's secret API key (Settings → API Keys → Secret keys →
--    "default", starts with sb_secret_) in Vault. First time:
--      select vault.create_secret('sb_secret_...', 'price_sync_service_key');
--    Already created (e.g. with an old key)? Replace it:
--      select vault.update_secret(
--        (select id from vault.secrets where name = 'price_sync_service_key'),
--        'sb_secret_...');

-- 3) Every day at 18:00 Philippine time (10:00 UTC), after the DA's updates.
select cron.schedule(
  'price-sync-daily',
  '0 10 * * *',
  $$
  select net.http_post(
    url := 'https://aujrkuagobrmdmqhnmfj.supabase.co/functions/v1/price-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'price_sync_service_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- Check it:
--   select jobname, schedule, active from cron.job;
--   select start_time, status from cron.job_run_details order by start_time desc limit 3;
--   select ran_at, ok, summary->>'saved_count' from price_sync_log order by ran_at desc limit 3;
-- Stop it:  select cron.unschedule('price-sync-daily');
