-- Reference prices for the opportunity-cost math ("What's the bet really
-- worth?", Reality Check, nudges). Replaces the hard-coded
-- src/constants/phPrices.ts as the source of truth (that file stays as the
-- offline/last-resort fallback).
--
-- Filled by:
--   * the `price-sync` Edge Function (daily) - source 'bantay_presyo' (DA, per
--     market, daily-ish) and 'psa' (PSA OpenSTAT API, monthly averages);
--   * people, in the Supabase dashboard - source 'manual' (items no API covers:
--     fare, fuel, meals, data, electricity...).
-- Each source keeps its own latest row, so a source's sanity check compares it
-- against its own previous value. `current_prices` picks the freshest.

create table if not exists reference_prices (
  item        text not null,           -- e.g. 'rice_kg' (matches the app's item keys)
  area        text not null,           -- 'davao_city' | 'PH' (national) ...
  source      text not null check (source in ('bantay_presyo', 'psa', 'manual')),
  price       numeric(10, 2) not null check (price > 0),
  unit        text not null,           -- 'kg', 'tray of 30', 'ride', ...
  as_of       date not null,           -- the date the price describes
  detail      jsonb not null default '{}'::jsonb, -- markets used, raw values, source link
  updated_at  timestamptz not null default now(),
  primary key (item, area, source)
);

-- One row per (item, area): the freshest price; on a tie prefer the
-- market-level source, then the official average, then manual.
create or replace view current_prices
with (security_invoker = true) as
select distinct on (item, area) item, area, source, price, unit, as_of, detail, updated_at
from reference_prices
order by item, area, as_of desc,
  case source when 'bantay_presyo' then 0 when 'psa' then 1 else 2 end;

-- Health log of each sync run (written by the Edge Function only).
create table if not exists price_sync_log (
  id      bigint generated always as identity primary key,
  ran_at  timestamptz not null default now(),
  ok      boolean not null,
  summary jsonb not null
);

-- Prices are public reference data: anyone signed in (or not) may read them.
-- No insert/update/delete policies: only the service role (Edge Function,
-- dashboard) writes.
alter table reference_prices enable row level security;
create policy "reference prices - public read" on reference_prices for select using (true);
alter table price_sync_log enable row level security; -- service role only

-- Seed: today's hard-coded values as national 'manual' rows, so the app has a
-- complete price list before the first sync. Dates = when they were verified
-- (see src/constants/phPrices.ts for the original sources).
insert into reference_prices (item, area, source, price, unit, as_of, detail) values
  ('jeepney_ride',      'PH', 'manual',   14, 'ride',        '2026-03-19', '{"source":"LTFRB minimum traditional PUJ fare"}'),
  ('rice_kg',           'PH', 'manual',   55, 'kg',          '2026-07-01', '{"source":"DA Bantay Presyo / PSA, well-milled"}'),
  ('gasoline_l',        'PH', 'manual',   77, 'liter',       '2026-07-01', '{"source":"DOE / GasWatch RON91 national average"}'),
  ('coffee_cup',        'PH', 'manual',  140, 'cup',         '2026-07-01', '{"source":"Numbeo PH cappuccino"}'),
  ('data_7gb',          'PH', 'manual',  149, 'pack',        '2026-07-01', '{"source":"GOMO 7GB no-expiry"}'),
  ('bangus_kg',         'PH', 'manual',  220, 'kg',          '2026-05-01', '{"source":"PSA price situationer, medium"}'),
  ('meal_restaurant',   'PH', 'manual',  250, 'meal',        '2026-07-01', '{"source":"Numbeo PH inexpensive restaurant"}'),
  ('eggs_tray30',       'PH', 'manual',  275, 'tray of 30',  '2026-05-01', '{"source":"PSA avg per piece x 30"}'),
  ('movie_ticket',      'PH', 'manual',  350, 'ticket',      '2026-07-01', '{"source":"estimate"}'),
  ('pork_liempo_kg',    'PH', 'manual',  380, 'kg',          '2026-07-01', '{"source":"DA Bantay Presyo NCR"}'),
  ('book',              'PH', 'manual',  450, 'book',        '2026-07-01', '{"source":"estimate"}'),
  ('groceries_week',    'PH', 'manual', 1500, 'week',        '2026-07-01', '{"source":"estimate"}'),
  ('electricity_month', 'PH', 'manual', 3000, 'month',       '2026-07-01', '{"source":"estimate"}'),
  ('groceries_month',   'PH', 'manual', 6000, 'month',       '2026-07-01', '{"source":"estimate"}')
on conflict (item, area, source) do nothing;
