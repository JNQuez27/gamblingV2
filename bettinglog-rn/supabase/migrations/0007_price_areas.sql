-- Places that reference prices are tied to, from specific city/municipality up
-- to region and country. Lets the app match a user to the nearest priced place
-- (lat/lng) and fall back up the chain (city → province → region → PH) for any
-- item that place doesn't have.
--
-- Bantay Presyo markets give city/municipality prices; PSA gives province,
-- City of Davao and region averages. Coordinates are the town/market centre
-- (approximate - good enough for "nearest place").

create table if not exists price_areas (
  area              text primary key,          -- key used in reference_prices.area
  name              text not null,             -- display name, e.g. 'Tagum City'
  level             text not null check (level in ('city', 'province', 'region', 'country')),
  city_municipality text,                      -- for level = 'city'
  province          text,                      -- province it belongs to (null for HUC Davao City / region / country)
  region            text,
  parent_area       text references price_areas(area), -- next level up for fallback
  bantay_region     text,                      -- Bantay Presyo region code to read; null = no Bantay data
  markets           text[] not null default '{}',      -- Bantay Presyo market names (exact, uppercase); empty = all markets in bantay_region
  psa_geo           text,                      -- PSA OpenSTAT Geolocation code, if PSA publishes this place
  lat               double precision,
  lng               double precision
);

insert into price_areas (area, name, level, city_municipality, province, region, parent_area, bantay_region, markets, psa_geo, lat, lng) values
  ('PH', 'Philippines', 'country', null, null, null, null, null, '{}', '000000000', 12.8797, 121.7740),
  ('davao_region', 'Davao Region (Region XI)', 'region', null, null, 'Davao Region', 'PH', '110000000', '{}', '110000000', 7.3042, 126.0893),
  -- Provinces (PSA averages)
  ('davao_del_norte',  'Davao del Norte',  'province', null, 'Davao del Norte',  'Davao Region', 'davao_region', null, '{}', '112300000', 7.5619, 125.6536),
  ('davao_del_sur',    'Davao del Sur',    'province', null, 'Davao del Sur',    'Davao Region', 'davao_region', null, '{}', '112400000', 6.7656, 125.3284),
  ('davao_de_oro',     'Davao de Oro',     'province', null, 'Davao de Oro',     'Davao Region', 'davao_region', null, '{}', '118200000', 7.6312, 126.0072),
  ('davao_oriental',   'Davao Oriental',   'province', null, 'Davao Oriental',   'Davao Region', 'davao_region', null, '{}', '112500000', 7.3172, 126.5420),
  ('davao_occidental', 'Davao Occidental', 'province', null, 'Davao Occidental', 'Davao Region', 'davao_region', null, '{}', '118600000', 6.0941, 125.6095),
  -- Cities / municipalities (Bantay Presyo markets). Davao City is a highly
  -- urbanized city: its fallback is the region, and PSA has its own series.
  ('davao_city',  'Davao City',  'city', 'Davao City',  null,               'Davao Region', 'davao_region',     '110000000', '{BANKEROHAN PUBLIC MARKET,AGDAO PUBLIC MARKET}', '112402000', 7.0731, 125.6128),
  ('tagum_city',  'Tagum City',  'city', 'Tagum City',  'Davao del Norte',  'Davao Region', 'davao_del_norte',  '110000000', '{TAGUM CITY PUBLIC MARKET}',  null, 7.4478, 125.8078),
  ('panabo_city', 'Panabo City', 'city', 'Panabo City', 'Davao del Norte',  'Davao Region', 'davao_del_norte',  '110000000', '{PANABO PUBLIC MARKET}',      null, 7.3080, 125.6840),
  ('digos_city',  'Digos City',  'city', 'Digos City',  'Davao del Sur',    'Davao Region', 'davao_del_sur',    '110000000', '{DIGOS CITY PUBLIC MARKET}',  null, 6.7497, 125.3572),
  ('nabunturan',  'Nabunturan',  'city', 'Nabunturan',  'Davao de Oro',     'Davao Region', 'davao_de_oro',     '110000000', '{NABUNTURAN PUBLIC MARKET}',  null, 7.6078, 125.9664),
  ('mati_city',   'Mati City',   'city', 'Mati City',   'Davao Oriental',   'Davao Region', 'davao_oriental',   '110000000', '{MATI CITY PUBLIC MARKET}',   null, 6.9551, 126.2166),
  ('cateel',      'Cateel',      'city', 'Cateel',      'Davao Oriental',   'Davao Region', 'davao_oriental',   '110000000', '{CATEEL PUBLIC MARKET}',      null, 7.7900, 126.4530),
  ('malita',      'Malita',      'city', 'Malita',      'Davao Occidental', 'Davao Region', 'davao_occidental', '110000000', '{MALITA PUBLIC MARKET}',      null, 6.4150, 125.6110),
  ('santa_maria', 'Santa Maria (Basiawan)', 'city', 'Santa Maria', 'Davao Occidental', 'Davao Region', 'davao_occidental', '110000000', '{BASIAWAN PUBLIC MARKET}', null, 6.5517, 125.4711)
on conflict (area) do nothing;

-- Every price row must belong to a known place.
alter table reference_prices
  add constraint reference_prices_area_fk foreign key (area) references price_areas(area) on update cascade;

-- current_prices now carries the place columns too.
drop view if exists current_prices;
create view current_prices
with (security_invoker = true) as
select distinct on (r.item, r.area)
  r.item, r.area, r.source, r.price, r.unit, r.as_of, r.detail, r.updated_at,
  a.name as area_name, a.level, a.city_municipality, a.province, a.region, a.parent_area, a.lat, a.lng
from reference_prices r
join price_areas a on a.area = r.area
order by r.item, r.area, r.as_of desc,
  case r.source when 'bantay_presyo' then 0 when 'psa' then 1 else 2 end;

alter table price_areas enable row level security;
create policy "price areas - public read" on price_areas for select using (true);
