import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getPriceData } from '@/services/prices.service';
import { saveSnapshot, loadSnapshot } from '@/services/offlineCache';
import { PRICE_ITEMS, legacyCost } from '@/constants/priceItems';
import { resolvePrice, pickAffordable, seededShuffle, NATIONAL, type PriceArea, type PriceRow } from '@/utils/priceArea';

type PriceData = { rows: PriceRow[]; areas: PriceArea[] };
export type LocalPrice = { price: number; areaName: string; source: PriceRow['source'] | 'bundled'; asOf?: string };
const CACHE_KEY = 'reference-prices'; // offlineCache key (not user-specific)
const AREA_KEY = 'price-area:v1'; // the chosen place key only - never coordinates

// The chosen place is shared by every screen using this hook (Home card,
// Spending limit, Price list): updating it on one screen updates the others
// right away instead of only after a restart.
let sharedArea: string | null = null;
const areaListeners = new Set<(area: string) => void>();
function publishArea(area: string) {
  sharedArea = area;
  areaListeners.forEach((l) => l(area));
}

// Local reference prices for the opportunity-cost math. Shows cached prices
// instantly, refreshes from Supabase, and remembers which place the user is
// priced for. The user CHOOSES the place (PlacePicker) - no location
// permission is used; only the chosen place key is kept on the phone.
export function usePrices() {
  const [data, setData] = useState<PriceData | null>(null);
  const [area, setArea] = useState<string>(sharedArea ?? NATIONAL);

  useEffect(() => {
    areaListeners.add(setArea);
    return () => {
      areaListeners.delete(setArea);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const cached = await loadSnapshot<PriceData>(CACHE_KEY);
      if (alive && cached) setData(cached);
      if (sharedArea === null) {
        try {
          const saved = await AsyncStorage.getItem(AREA_KEY);
          if (sharedArea === null) publishArea(saved ?? NATIONAL);
        } catch {
          // storage unavailable - stay on national prices
        }
      }
      try {
        const fresh = await getPriceData();
        if (!alive) return;
        setData(fresh);
        void saveSnapshot(CACHE_KEY, fresh);
      } catch {
        // offline - keep cached / bundled prices
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const chooseArea = useCallback((key: string) => {
    publishArea(key);
    AsyncStorage.setItem(AREA_KEY, key).catch(() => {});
  }, []);

  // Price for an item key at the user's place (with fallback), or the bundled
  // national figure before any prices have loaded.
  const priceOf = useCallback(
    (key: string): LocalPrice | undefined => {
      if (data) {
        const r = resolvePrice(data.rows, data.areas, area, key);
        if (r) return { price: r.price, areaName: r.areaName, source: r.source, asOf: r.as_of };
      }
      const item = PRICE_ITEMS.find((i) => i.key === key);
      const cost = item && legacyCost(item);
      return cost ? { price: cost, areaName: 'Philippines', source: 'bundled' } : undefined;
    },
    [data, area],
  );

  // Random per screen visit (salt) AND per amount: each amount gets its own
  // shuffle, so the first item isn't always the same.
  const salt = useMemo(() => Math.floor(Math.random() * 1e9), []);

  // A peso amount in everyday things: up to `limit` varied items it can buy,
  // each with its unit price and the exact total.
  const realThings = useCallback(
    (amount: number, limit: number) =>
      pickAffordable(seededShuffle(PRICE_ITEMS, salt + Math.round(amount * 100)), (it) => priceOf(it.key)?.price, amount, limit).map(({ item, count, total }) => ({
        ...item,
        count,
        total,
        unit: count === 1 ? item.one : item.many,
        p: priceOf(item.key)!,
      })),
    [salt, priceOf],
  );

  const place = data?.areas.find((a) => a.area === area);
  const areaName = place?.name ?? 'Philippines';
  // Shown in the UI: town + province when a town is chosen, e.g.
  // "Tagum City, Davao del Norte"; Davao City (no province) → "Davao City".
  const placeLabel =
    place?.level === 'city' && place.province && place.province !== place.name
      ? `${place.name}, ${place.province}`
      : areaName;
  return {
    area,
    areaName,
    placeLabel,
    isNational: area === NATIONAL,
    ready: data !== null, // live or cached prices loaded (else bundled fallback only)
    areas: data?.areas ?? [],
    chooseArea,
    priceOf,
    realThings,
  };
}
