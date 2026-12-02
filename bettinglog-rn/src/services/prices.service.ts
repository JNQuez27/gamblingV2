import { supabase } from '@/services/supabase';
import type { PriceArea, PriceRow } from '@/utils/priceArea';

// Reference prices kept fresh by the price-sync Edge Function (DA Bantay
// Presyo + PSA + DOE + manual rows). Public data - readable without signing in.
export async function getPriceData(): Promise<{ rows: PriceRow[]; areas: PriceArea[] }> {
  const [rows, areas] = await Promise.all([
    supabase.from('current_prices').select('item, area, source, price, unit, as_of'),
    supabase.from('price_areas').select('area, name, level, province, parent_area, lat, lng'),
  ]);
  if (rows.error) throw rows.error;
  if (areas.error) throw areas.error;
  return {
    rows: (rows.data ?? []).map((r) => ({ ...r, price: Number(r.price) })) as PriceRow[],
    areas: (areas.data ?? []) as PriceArea[],
  };
}
