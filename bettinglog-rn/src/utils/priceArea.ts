// Pure helpers for local reference prices: look an item's price up for the
// user's chosen place with fallback (town → province → region → PH).

export type PriceArea = {
  area: string;
  name: string;
  level: 'city' | 'province' | 'region' | 'country';
  province?: string | null;
  parent_area: string | null;
  lat: number | null;
  lng: number | null;
};

export type PriceRow = {
  item: string;
  area: string;
  source: 'bantay_presyo' | 'psa' | 'doe' | 'manual';
  price: number;
  unit: string;
  as_of: string;
};

export const NATIONAL = 'PH';

// A shuffled copy of `items`, the same for the same seed (mulberry32 +
// Fisher-Yates). Seeded by the typed amount, so each amount gets its own random
// mix but the list doesn't reshuffle on every re-render.
export function seededShuffle<T>(items: T[], seed: number): T[] {
  let t = seed >>> 0;
  const rand = () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// How many whole units `amount` buys at `price`, computed in integer centavos
// so floating-point never turns ₱500 / ₱62.50 into 7.9999 (→ 7).
export function affordableCount(amount: number, price: number): number {
  const a = Math.round(amount * 100);
  const p = Math.round(price * 100);
  return p > 0 && a > 0 ? Math.floor(a / p) : 0;
}

// The first `limit` items (in the given order) that `amount` can buy, at most
// one per `icon` kind so the list stays varied. Each result carries the unit
// price and the exact total spent, so the user can check the math.
export function pickAffordable<T extends { icon: string }>(
  ordered: T[],
  priceOf: (item: T) => number | undefined,
  amount: number,
  limit: number,
): { item: T; price: number; count: number; total: number }[] {
  const out: { item: T; price: number; count: number; total: number }[] = [];
  const kinds = new Set<string>();
  for (const item of ordered) {
    if (out.length >= limit) break;
    if (kinds.has(item.icon)) continue;
    const price = priceOf(item);
    if (price === undefined) continue;
    const count = affordableCount(amount, price);
    if (count < 1) continue;
    kinds.add(item.icon);
    out.push({ item, price, count, total: (count * Math.round(price * 100)) / 100 });
  }
  return out;
}

// Price of an item for a place, walking up parent_area until a row exists.
export function resolvePrice(
  rows: PriceRow[],
  areas: PriceArea[],
  area: string,
  item: string,
): (PriceRow & { areaName: string }) | null {
  const byKey = new Map(areas.map((a) => [a.area, a]));
  const seen = new Set<string>();
  let cur: string | null = area;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const row = rows.find((r) => r.area === cur && r.item === item);
    if (row) return { ...row, areaName: byKey.get(cur)?.name ?? cur };
    cur = byKey.get(cur)?.parent_area ?? (cur === NATIONAL ? null : NATIONAL);
  }
  return null;
}
