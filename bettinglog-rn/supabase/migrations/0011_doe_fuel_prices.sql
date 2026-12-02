-- DOE fuel prices (gasoline RON 91, diesel) from the DOE Mindanao Field
-- Office's weekly "Price Monitoring of Liquid Fuels" PDF, read by the
-- price-sync Edge Function.
--  * reference_prices.source gains 'doe'.
--  * price_areas.doe_cities = the city names as printed in that PDF; a place
--    with several gets their median. Empty = falls back to its parent area.

alter table reference_prices drop constraint if exists reference_prices_source_check;
alter table reference_prices
  add constraint reference_prices_source_check check (source in ('bantay_presyo', 'psa', 'doe', 'manual'));

-- Freshest first; on a tie prefer measured sources (market / DOE), then PSA, then manual.
-- Same columns as migration 0007's version; only the tie-break changes.
create or replace view current_prices
with (security_invoker = true) as
select distinct on (r.item, r.area)
  r.item, r.area, r.source, r.price, r.unit, r.as_of, r.detail, r.updated_at,
  a.name as area_name, a.level, a.city_municipality, a.province, a.region, a.parent_area, a.lat, a.lng
from reference_prices r
join price_areas a on a.area = r.area
order by r.item, r.area, r.as_of desc,
  case r.source when 'bantay_presyo' then 0 when 'doe' then 0 when 'psa' then 1 else 2 end;

alter table price_areas add column if not exists doe_cities text[] not null default '{}';

update price_areas set doe_cities = v.cities
from (values
  ('davao_region', '{Davao City,Tagum City,Panabo City,Island Garden City of Samal,Kapalong,Santo Tomas,Digos City,Santa Cruz,Sulop,Mati City,Lupon,Baganga,Governor Generoso,Nabunturan,Montevista,Pantukan,Mawab,Maco,Santa Maria}'::text[]),
  ('davao_del_norte',  '{Tagum City,Panabo City,Island Garden City of Samal,Kapalong,Santo Tomas}'::text[]),
  ('davao_del_sur',    '{Digos City,Santa Cruz,Sulop}'::text[]),
  ('davao_de_oro',     '{Nabunturan,Montevista,Pantukan,Mawab,Maco}'::text[]),
  ('davao_oriental',   '{Mati City,Lupon,Baganga,Governor Generoso}'::text[]),
  ('davao_occidental', '{Santa Maria}'::text[]),
  ('davao_city',  '{Davao City}'::text[]),
  ('tagum_city',  '{Tagum City}'::text[]),
  ('panabo_city', '{Panabo City}'::text[]),
  ('digos_city',  '{Digos City}'::text[]),
  ('nabunturan',  '{Nabunturan}'::text[]),
  ('mati_city',   '{Mati City}'::text[]),
  ('santa_maria', '{Santa Maria}'::text[])
) as v(area, cities)
where price_areas.area = v.area;
