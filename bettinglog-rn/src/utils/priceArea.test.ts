import {
  resolvePrice,
  affordableCount,
  seededShuffle,
  pickAffordable,
  type PriceArea,
  type PriceRow,
} from './priceArea';

test('affordableCount is exact (no floating-point off-by-one)', () => {
  expect(affordableCount(500, 225)).toBe(2); // 2 trays = ₱450
  expect(affordableCount(500, 62.06)).toBe(8); // 8 × 62.06 = 496.48
  expect(affordableCount(500, 62.5)).toBe(8); // exactly 500.00 → 8, not 7
  expect(affordableCount(0.3, 0.1)).toBe(3); // classic FP trap: 0.3/0.1 = 2.999…
  expect(affordableCount(100, 0)).toBe(0);
  expect(affordableCount(10, 54)).toBe(0);
});

test('pickAffordable: one per kind, exact totals, skips what the amount cannot buy', () => {
  const items = [
    { key: 'liempo', icon: 'meat', price: 380 },
    { key: 'chicken', icon: 'meat', price: 185 }, // same kind as liempo → skipped
    { key: 'eggs', icon: 'egg', price: 225 },
    { key: 'electricity', icon: 'power', price: 3000 }, // too expensive for ₱500
    { key: 'rice', icon: 'rice', price: 54 },
  ];
  const got = pickAffordable(items, (i) => i.price, 500, 5);
  expect(got.map((g) => g.item.key)).toEqual(['liempo', 'eggs', 'rice']);
  expect(got.map((g) => [g.count, g.total])).toEqual([
    [1, 380],
    [2, 450],
    [9, 486],
  ]);
  for (const g of got) expect(g.total).toBeLessThanOrEqual(500);
});

// Subset of the price_areas seed (migration 0007).
const areas: PriceArea[] = [
  { area: 'PH', name: 'Philippines', level: 'country', parent_area: null, lat: 12.8797, lng: 121.774 },
  { area: 'davao_region', name: 'Davao Region', level: 'region', parent_area: 'PH', lat: 7.3042, lng: 126.0893 },
  { area: 'davao_occidental', name: 'Davao Occidental', level: 'province', parent_area: 'davao_region', lat: 6.0941, lng: 125.6095 },
  { area: 'davao_city', name: 'Davao City', level: 'city', parent_area: 'davao_region', lat: 7.0731, lng: 125.6128 },
  { area: 'tagum_city', name: 'Tagum City', level: 'city', parent_area: 'davao_region', lat: 7.4478, lng: 125.8078 },
  { area: 'santa_maria', name: 'Santa Maria', level: 'city', parent_area: 'davao_occidental', lat: 6.5517, lng: 125.4711 },
];
const row = (area: string, item: string, price: number): PriceRow => ({
  area, item, price, source: 'bantay_presyo', unit: 'kg', as_of: '2026-09-08',
});

test('resolvePrice falls back town → province → region → PH', () => {
  const rows = [
    row('santa_maria', 'rice_kg', 55),
    row('davao_occidental', 'pork_liempo_kg', 305),
    row('davao_region', 'ginger_kg', 117.14),
    { ...row('PH', 'jeepney_ride', 14), source: 'manual' as const },
  ];
  expect(resolvePrice(rows, areas, 'santa_maria', 'rice_kg')?.price).toBe(55);
  expect(resolvePrice(rows, areas, 'santa_maria', 'pork_liempo_kg')).toMatchObject({ price: 305, areaName: 'Davao Occidental' });
  expect(resolvePrice(rows, areas, 'santa_maria', 'ginger_kg')?.areaName).toBe('Davao Region');
  expect(resolvePrice(rows, areas, 'santa_maria', 'jeepney_ride')?.price).toBe(14);
  expect(resolvePrice(rows, areas, 'santa_maria', 'unknown_item')).toBeNull();
  expect(resolvePrice(rows, [], 'nowhere', 'jeepney_ride')?.price).toBe(14); // unknown place → PH
});

test('seededShuffle: same seed same order, different seeds differ, nothing lost', () => {
  const items = Array.from({ length: 20 }, (_, i) => i);
  expect(seededShuffle(items, 42)).toEqual(seededShuffle(items, 42));
  expect([...seededShuffle(items, 42)].sort((a, b) => a - b)).toEqual(items);
  // over many amounts, the first item varies (not always the same one)
  const firsts = new Set(Array.from({ length: 50 }, (_, s) => seededShuffle(items, 1000 + s * 100)[0]));
  expect(firsts.size).toBeGreaterThan(8);
});
