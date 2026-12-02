// price-sync core: fetch + parse + sanity-check reference prices.
// Plain TypeScript with only standard `fetch` - no Deno or Supabase imports -
// so the same code runs in the Edge Function, in Jest, and from Node.
//
// Sources (see AI_CONTEXT.md "Reference prices"):
//  * DA Bantay Presyo - the internal endpoints its own web tables call. Not a
//    public API: if the DA redesigns the site, parsing throws and the sync
//    keeps the last good price (and falls back to PSA). Parsing locates
//    columns/rows by their text, not by position, to survive small changes.
//  * PSA OpenSTAT - official PX-Web JSON API, monthly average retail prices.

export const BANTAY_BASE = 'http://www.bantaypresyo.da.gov.ph';
export const PSA_BASE = 'https://openstat.psa.gov.ph/PXWeb/api/v1/en/DB/2M/2018NEW';

// Max move vs. the same source's previous value before a price is held back.
// Produce and fish swing more week to week, so they get more room. A jump is
// only checked when the two readings are within JUMP_WINDOW_DAYS of each other:
// a change that's still there after that is real, so the guard self-heals
// instead of freezing a price forever.
export const MAX_JUMP = 0.3;
export const MAX_JUMP_VOLATILE = 0.6;
export const JUMP_WINDOW_DAYS = 7;

type Category = 'rice' | 'meat' | 'fish' | 'corn' | 'legumes' | 'fruits' | 'highland' | 'lowland' | 'spices' | 'others';
type Endpoint = { page: string; head: string; price: string; commodity: string };
// Bantay Presyo page/endpoints per category ("commodity" form value). Rice,
// meat and fish have their own pages; everything else shares the "others" one.
const other = (commodity: string): Endpoint => ({
  page: 'tbl_others.php',
  head: 'tbl_price_get_comm_header_other.php',
  price: 'tbl_price_get_comm_others.php',
  commodity,
});
export const BANTAY_CATEGORIES: Record<Category, Endpoint> = {
  rice: { page: 'tbl_rice.php', head: 'tbl_price_get_comm_header_rice.php', price: 'tbl_price_get_comm_price_rice.php', commodity: '1' },
  meat: { page: 'tbl_meat.php', head: 'tbl_price_get_comm_header_meat.php', price: 'tbl_price_get_comm_price_meat.php', commodity: '8' },
  fish: { page: 'tbl_fish.php', head: 'tbl_price_get_comm_header_fish.php', price: 'tbl_price_get_comm_price_fish.php', commodity: '4' },
  corn: other('2'),
  legumes: other('3'),
  fruits: other('5'),
  highland: other('6'),
  lowland: other('7'),
  spices: other('9'),
  others: other('10'),
};

export type ItemDef = {
  unit: string;
  multiplier?: number; // source unit → app unit (eggs: per piece → tray of 30)
  range: [number, number]; // plausible ₱ range in app units; outside = rejected
  volatile?: boolean; // produce/fish: allow MAX_JUMP_VOLATILE
  bantay: { category: Category; row: RegExp };
  psa?: { table: string; label: RegExp }; // absent = not in PSA's retail tables
};

// PSA 2018-based retail price tables.
const PSA = {
  cereals: '0042M4ARN01.px',
  rootcrops: '0042M4ARN02.px',
  beans: '0042M4ARN03.px',
  condiments: '0042M4ARN04.px',
  fruitVeg: '0042M4ARN05.px',
  leafy: '0042M4ARN06.px',
  fruits: '0042M4ARN07.px',
  livestock: '0042M4ARN09.px',
  poultry: '0042M4ARN10.px',
  fish: '0042M4ARN11.px',
};
const p = (table: string, label: RegExp) => ({ table, label });
const kg = (category: Category, row: RegExp, range: [number, number], psa?: ItemDef['psa'], volatile?: boolean): ItemDef => ({
  unit: 'kg',
  range,
  volatile,
  bantay: { category, row },
  psa,
});

// corn grits, beef brisket and tambakol: PSA has no Davao Region series, so
// Bantay Presyo only (like sugar, oil and mungbean, which PSA doesn't track).
// Everyday goods, each priced in at least 5 of Region XI's 10 markets so the
// median means something. Ranges are generous on purpose (onion hit ₱700/kg in
// 2023); they only catch parsing garbage. Keys = reference_prices.item.
export const ITEMS: Record<string, ItemDef> = {
  // Staples
  rice_kg: kg('rice', /^COMMERCIAL \(LOCAL\) Well Milled$/i, [20, 150], p(PSA.cereals, /^RICE, WELL-MILLED, 1 KG$/i)),
  rice_regular_kg: kg('rice', /^COMMERCIAL \(LOCAL\) Regular Milled$/i, [20, 150], p(PSA.cereals, /^RICE, REGULAR-MILLED, 1 KG$/i)),
  corn_grits_kg: kg('corn', /^Corn Grits \(White, Food Grade\)$/i, [20, 200]),
  mungbean_kg: kg('legumes', /^Mungbean$/i, [50, 400]),
  sugar_brown_kg: kg('others', /^Sugar \(Brown\)$/i, [30, 200]),
  sugar_refined_kg: kg('others', /^Sugar \(Refined\)$/i, [40, 250]),
  cooking_oil_l: { unit: 'liter', range: [50, 400], bantay: { category: 'others', row: /^Cooking Oil Palm 1L$/i } },
  // Meat, poultry, eggs
  pork_liempo_kg: kg('meat', /^Pork Belly \(Liempo\)$/i, [150, 900], p(PSA.livestock, /^FRESH PORK, LIEMPO, 1 KG$/i)),
  pork_kasim_kg: kg('meat', /^Pork Ham \(Kasim\)$/i, [150, 800], p(PSA.livestock, /^FRESH PORK, KASIM, 1 KG$/i)),
  beef_brisket_kg: kg('meat', /^Beef Brisket$/i, [200, 1000]),
  whole_chicken_kg: kg('meat', /^Whole Chicken$/i, [100, 500], p(PSA.poultry, /^FRESH CHICKEN, FULLY DRESSED, BROILER, 1 KG$/i)),
  eggs_tray30: {
    unit: 'tray of 30',
    multiplier: 30,
    range: [90, 750],
    bantay: { category: 'meat', row: /^Chicken Egg \(White, Medium\)$/i },
    psa: p(PSA.poultry, /^FRESH EGG, CHICKEN, MEDIUM, 1 PC$/i),
  },
  // Fish
  bangus_kg: kg('fish', /^Bangus \(Medium\)$/i, [80, 600], p(PSA.fish, /^FRESH FISH, MILKFISH, BANGUS, MEDIUM, 1 KG$/i), true),
  tilapia_kg: kg('fish', /^Tilapia$/i, [60, 400], p(PSA.fish, /^FRESH FISH, TILAPIA, MEDIUM, 1 KG$/i), true),
  tambakol_kg: kg('fish', /^Yellow-Fin Tuna \(Tambakol\)$/i, [100, 800], undefined, true),
  // Vegetables
  cabbage_kg: kg('highland', /^Cabbage \(Scorpio\)$/i, [15, 300], p(PSA.leafy, /^CABBAGE, 1 KG$/i), true),
  carrots_kg: kg('highland', /^Carrots$/i, [20, 400], p(PSA.rootcrops, /^CARROT, 1 KG$/i), true),
  potato_kg: kg('highland', /^White Potato$/i, [30, 300], p(PSA.rootcrops, /^POTATO, 1 KG$/i), true),
  tomato_kg: kg('lowland', /^Tomato$/i, [15, 400], p(PSA.fruitVeg, /^TOMATO, 1 KG$/i), true),
  eggplant_kg: kg('lowland', /^Eggplant$/i, [20, 300], p(PSA.fruitVeg, /^EGGPLANT, LONG, PURPLE, 1 KG$/i), true),
  ampalaya_kg: kg('lowland', /^Ampalaya$/i, [30, 400], p(PSA.fruitVeg, /^BITTER GOURD \(AMPALAYA\), FRUIT, 1 KG$/i), true),
  squash_kg: kg('lowland', /^Squash$/i, [10, 200], p(PSA.fruitVeg, /^SQUASH, 1 KG$/i), true),
  sitaw_kg: kg('lowland', /^Sitao$/i, [20, 400], p(PSA.beans, /^STRING BEANS, 1 KG$/i), true),
  pechay_kg: kg('lowland', /^Pechay \(Native\)$/i, [20, 300], p(PSA.leafy, /^PECHAY, NATIVE, 1 KG$/i), true),
  // Spices
  red_onion_kg: kg('spices', /^Red Onion$/i, [40, 900], p(PSA.condiments, /^ONION RED CREOLE \(BERMUDA RED\), 1 KG$/i), true),
  garlic_kg: kg('spices', /^Garlic\s*\(Imported\)$/i, [50, 700], p(PSA.condiments, /^GARLIC, IMPORTED, 1 KG$/i), true),
  ginger_kg: kg('spices', /^Ginger$/i, [40, 600], p(PSA.condiments, /^GINGER, LOOSE, 1 KG$/i), true),
  // Fruits
  banana_lakatan_kg: kg('fruits', /^Banana \(Lakatan\)$/i, [30, 250], p(PSA.fruits, /^FRESH FRUIT, BANANA, LAKATAN, MEDIUM, 1 KG$/i), true),
  calamansi_kg: kg('fruits', /^Calamansi$/i, [20, 400], p(PSA.fruits, /^CALAMANSI, LOOSE, 1 KG$/i), true),
  mango_kg: kg('fruits', /^Mango \(Carabao\)$/i, [40, 400], p(PSA.fruits, /^FRESH FRUIT, MANGO, KALABAW, RIPE, MEDIUM, 1 KG$/i), true),
};

// Fuel, from the DOE Mindanao Field Office's weekly "Price Monitoring of Liquid
// Fuels" PDF: one block per city with the prevailing ("common") pump price per
// product. Keys = reference_prices.item; `product` = the PDF's product label.
export type FuelDef = { product: string; unit: string; range: [number, number]; volatile: true };
// Every product in the report; weeks/places with "NONE" simply have no row.
const fuel = (product: string): FuelDef => ({ product, unit: 'liter', range: [40, 250], volatile: true });
export const FUELS: Record<string, FuelDef> = {
  gasoline_l: fuel('RON 91'),
  gasoline_ron95_l: fuel('RON 95'),
  gasoline_ron97_l: fuel('RON 97'),
  gasoline_ron100_l: fuel('RON 100'),
  diesel_l: fuel('DIESEL'),
  diesel_plus_l: fuel('DIESEL PLUS'),
  kerosene_l: fuel('KEROSENE'),
};
export const DOE_MINDANAO_URL = 'https://doe.gov.ph/data-and-prices/liquid-fuels/retail-pump-prices/mindanao-pump-prices';

// A place to price, as stored in the price_areas table (migration 0007). The
// function reads these rows, so adding a place is an SQL insert, not a deploy.
//  * bantay_region: Bantay Presyo region code to read (null = none);
//    markets: which of its market columns count (empty = every market).
//  * psa_geo: PSA OpenSTAT Geolocation code (null = PSA has no series).
//  * doe_cities: city names as printed in the DOE fuel PDF; several = median
//    (migration 0011). Empty = no DOE fuel price for this place.
export type AreaDef = {
  area: string;
  bantay_region: string | null;
  markets: string[];
  psa_geo: string | null;
  doe_cities?: string[];
};

// ---------- pure helpers ----------

const decode = (s: string) =>
  s.replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
const text = (html: string) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const tableRows = (html: string): string[][] =>
  [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((tr) =>
    [...tr[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => text(c[1])),
  );
const toPrice = (s: string): number | null => {
  const n = Number(s.replace(/,/g, ''));
  return s !== '' && Number.isFinite(n) && n > 0 ? n : null; // "N/A", "-", "" → null
};

export type BantayTable = { markets: string[]; rows: { name: string; spec: string; values: (number | null)[] }[] };

// Header = COMMODITY, SPECIFICATIONS, then one column per market.
export function parseBantayTable(headHtml: string, priceHtml: string): BantayTable {
  const head = tableRows(headHtml)[0] ?? [];
  const first = head.findIndex((h) => /SPECIFICATION/i.test(h)) + 1;
  if (first < 2) throw new Error('Bantay Presyo layout changed: no SPECIFICATIONS header');
  const markets = head.slice(first);
  if (markets.length === 0) throw new Error('Bantay Presyo layout changed: no market columns');
  const rows = tableRows(priceHtml)
    .filter((r) => r.length === first + markets.length)
    .map((r) => ({ name: r[0], spec: r[1], values: r.slice(first).map(toPrice) }));
  if (rows.length === 0) throw new Error('Bantay Presyo layout changed: no price rows');
  return { markets, rows };
}

// Prices of one commodity row, in the given markets (matched by name) or in
// every market of the table when `markets` is omitted.
export function marketPrices(table: BantayTable, row: RegExp, markets?: string[]) {
  const r = table.rows.find((x) => row.test(x.name));
  if (!r) return [];
  const wanted = markets?.map((m) => m.toUpperCase());
  return table.markets
    .map((m, i) => ({ market: m, price: r.values[i] }))
    .filter(
      (x): x is { market: string; price: number } =>
        x.price !== null && (!wanted || wanted.includes(x.market.toUpperCase())),
    );
}

export function median(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

// "September 08, 2026" → "2026-09-08"
export function parseBantayDate(s: string): string | null {
  const m = s.trim().match(/^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/);
  const mi = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
  return m && mi >= 0 ? iso(Number(m[3]), mi, Number(m[2])) : null;
}

// Latest published month from a PX-Web "json" response (rows for one
// commodity). The value is a whole-month average, so it is dated the month's
// last day ("as of end of month").
export function latestPsaMonth(
  data: { key: string[]; values: string[] }[],
  yearLabel: Record<string, string>,
): { price: number; asOf: string; period: string } | null {
  let best: { price: number; asOf: string; period: string } | null = null;
  for (const row of data) {
    const year = Number(yearLabel[row.key[2]]);
    const month = Number(row.key[3]); // 0..11 = Jan..Dec, 12 = Annual
    const price = toPrice(row.values[0] ?? '');
    if (!year || month > 11 || price === null) continue;
    const asOf = iso(year, month, new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
    if (!best || asOf > best.asOf) best = { price, asOf, period: `${MONTHS[month]} ${year}` };
  }
  return best;
}

const daysBetween = (a: string, b: string) => Math.abs(Date.parse(b) - Date.parse(a)) / 86_400_000;

// Reason to reject a new price, or null if it looks plausible. `previous` is
// the same source's last saved value for this item/area.
export function rejectReason(
  item: Pick<ItemDef, 'range' | 'volatile'>,
  price: number,
  asOf: string,
  previous?: { price: number; asOf: string },
): string | null {
  if (price < item.range[0] || price > item.range[1]) return `out of range ${item.range[0]}-${item.range[1]}`;
  if (!previous || daysBetween(previous.asOf, asOf) > JUMP_WINDOW_DAYS) return null;
  const limit = item.volatile ? MAX_JUMP_VOLATILE : MAX_JUMP;
  const change = (price - previous.price) / previous.price;
  return Math.abs(change) > limit ? `jumped ${Math.round(change * 100)}% from ${previous.price} within ${JUMP_WINDOW_DAYS} days` : null;
}

// ---- DOE fuel PDF ----

// The newest weekly report linked from the DOE Mindanao listing page. Links sit
// under a <strong>YEAR</strong> heading with text like "November 3 to 9",
// "October 27 to November 2" or "September 29 to Oct 5"; as_of = the week's
// last day.
export function latestDoeReport(html: string): { url: string; asOf: string; label: string } | null {
  let year = 0;
  let best: { url: string; asOf: string; label: string } | null = null;
  const re = /<strong>\s*(20\d\d)\s*<\/strong>|<a\s[^>]*href="([^"]+\.pdf[^"]*)"[^>]*>([^<]+)<\/a>/gi;
  for (const m of html.matchAll(re)) {
    if (m[1]) {
      year = Number(m[1]);
      continue;
    }
    const label = decode(m[3]).trim();
    const d = label.match(/^([a-z]+)\.?\s+(\d{1,2})\s*(?:to|-|–)\s*(?:([a-z]+)\.?\s+)?(\d{1,2})$/i);
    if (!d || !year) continue;
    const month = (name: string) => MONTHS.findIndex((mo) => mo.startsWith(name.toLowerCase().slice(0, 3)));
    const endMonth = month(d[3] ?? d[1]);
    if (endMonth < 0) continue;
    const asOf = iso(year, endMonth, Number(d[4]));
    if (!best || asOf > best.asOf) best = { url: decode(m[2]), asOf, label };
  }
  return best;
}

// One positioned text run from a PDF page (x, y in PDF points, y grows upward).
export type PdfText = { s: string; x: number; y: number; page: number };
const PRODUCTS = ['RON 100', 'RON 97', 'RON 95', 'RON 91', 'DIESEL', 'DIESEL PLUS', 'KEROSENE'];
export const normCity = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

// City (normalised name) → product → common price, from the PDF's text runs.
// ponytail: keyed by city name alone (no province); fine while Davao Region's
// names are unique in the Mindanao report (checked 2026-11-11), key by
// province + city if a duplicate ever appears.
// Each page: the "CITY /" and "PRODUCT" headers give the column positions;
// product rows come in blocks of 7 starting at RON 100; the city label (maybe
// split over lines) sits beside its block; the common price is the last cell
// of each row ("NONE" = no common price, skipped).
export function parseDoeReport(texts: PdfText[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  const pages = [...new Set(texts.map((t) => t.page))];
  for (const page of pages) {
    const ts = texts.filter((t) => t.page === page && t.s.trim());
    const cityX = ts.find((t) => /^CITY\s*\/?$/i.test(t.s.trim()))?.x;
    const productX = ts.find((t) => /^PRODUCT$/i.test(t.s.trim()))?.x;
    if (cityX === undefined || productX === undefined) continue;
    const rows = ts
      .filter((t) => PRODUCTS.includes(t.s.trim().toUpperCase()) && Math.abs(t.x - productX) < 20)
      .sort((a, b) => b.y - a.y);
    const blocks: PdfText[][] = [];
    for (const r of rows) {
      if (r.s.trim().toUpperCase() === 'RON 100' || !blocks.length) blocks.push([]);
      blocks[blocks.length - 1].push(r);
    }
    // Each label line goes to the block nearest to it (long names wrap past
    // their block's own rows).
    const gap = (l: PdfText, b: PdfText[]) => Math.max(0, l.y - b[0].y, b[b.length - 1].y - l.y);
    const labelsOf = new Map<PdfText[], PdfText[]>();
    const isHeader = (t: PdfText) => /^(CITY\s*\/?|MUNICIPALITY)$/i.test(t.s.trim());
    for (const l of ts.filter((t) => t.x >= cityX - 15 && t.x < productX - 15 && !isHeader(t))) {
      const near = blocks.reduce((a, b) => (gap(l, b) < gap(l, a) ? b : a), blocks[0]);
      if (near && gap(l, near) < 20) labelsOf.set(near, [...(labelsOf.get(near) ?? []), l]);
    }
    for (const block of blocks) {
      const name = normCity(
        (labelsOf.get(block) ?? [])
          .sort((a, b) => b.y - a.y || a.x - b.x)
          .map((l) => l.s)
          .join(' '),
      );
      if (!name) continue;
      for (const r of block) {
        const last = ts.filter((t) => Math.abs(t.y - r.y) < 2.5 && t.x > r.x).sort((a, b) => b.x - a.x)[0];
        const price = last ? toPrice(last.s) : null;
        if (price !== null) (out[name] ??= {})[r.s.trim().toUpperCase()] = price;
      }
    }
  }
  return out;
}

// ---------- fetching ----------

// Every call to a government source gets a time limit, so one hung server
// can't stall the whole daily run. A timeout throws a clear error that
// collect() records as a problem for that source; the other places still sync.
export const FETCH_TIMEOUT_MS = 15_000;

export async function timedFetch(url: string, init: RequestInit = {}, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    const name = (e as { name?: string })?.name;
    if (name === 'TimeoutError' || name === 'AbortError') throw new Error(`${url} → timed out after ${timeoutMs / 1000}s`);
    throw e;
  }
}

const post = async (url: string, body: string, type: string) => {
  const res = await timedFetch(url, { method: 'POST', headers: { 'Content-Type': type }, body });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return (await res.text()).replace(/^﻿/, ''); // PSA responses start with a BOM
};

export async function fetchBantay(category: Category, region: string) {
  const c = BANTAY_CATEGORIES[category];
  const form = `commodity=${c.commodity}&region=${region}`;
  const type = 'application/x-www-form-urlencoded';
  const [head, price, date] = await Promise.all([
    post(`${BANTAY_BASE}/${c.head}`, form, type),
    post(`${BANTAY_BASE}/${c.price}`, form, type),
    post(`${BANTAY_BASE}/${c.page}`, `action=get_latest_date&${form}`, type),
  ]);
  const asOf = parseBantayDate(text(date));
  if (!asOf) throw new Error(`Bantay Presyo layout changed: unreadable date "${text(date).slice(0, 40)}"`);
  return { table: parseBantayTable(head, price), asOf };
}

type PsaResult = { price: number; asOf: string; period: string } | null;

// One request per PSA table for all wanted commodities x all wanted places.
// Returns latest month per geo, per item key. An item whose label isn't in
// the table maps to an Error so the caller can report it without losing the
// rest; a place PSA has no figure for maps to null.
export async function fetchPsaTable(
  table: string,
  wanted: { key: string; label: RegExp }[],
  geos: string[],
): Promise<Record<string, Record<string, PsaResult | Error>>> {
  const metaRes = await timedFetch(`${PSA_BASE}/${table}`);
  if (!metaRes.ok) throw new Error(`PSA ${table} → HTTP ${metaRes.status}`);
  const meta = JSON.parse((await metaRes.text()).replace(/^\uFEFF/, '')) as {
    variables: { code: string; values: string[]; valueTexts: string[] }[];
  };
  const v = (code: string) => meta.variables.find((x) => x.code === code);
  const commodity = v('Commodity');
  const years = v('Year');
  const geo = v('Geolocation');
  if (!commodity || !years || !geo) throw new Error(`PSA ${table}: layout changed (no Commodity/Year/Geolocation)`);
  const yearLabel = Object.fromEntries(years.values.map((c, i) => [c, years.valueTexts[i]]));
  const knownGeos = geos.filter((g) => geo.values.includes(g));

  const out: Record<string, Record<string, PsaResult | Error>> = Object.fromEntries(geos.map((g) => [g, {}]));
  const codeOf: Record<string, string> = {}; // PSA commodity code → item key
  for (const w of wanted) {
    const i = commodity.valueTexts.findIndex((t) => w.label.test(t));
    if (i < 0) for (const g of geos) out[g][w.key] = new Error(`PSA ${table}: commodity ${w.label} not found`);
    else codeOf[commodity.values[i]] = w.key;
  }
  const codes = Object.keys(codeOf);
  if (codes.length === 0 || knownGeos.length === 0) return out;

  const query = {
    query: [
      { code: 'Geolocation', selection: { filter: 'item', values: knownGeos } },
      { code: 'Commodity', selection: { filter: 'item', values: codes } },
      { code: 'Year', selection: { filter: 'top', values: ['2'] } }, // this + last year (covers January)
    ],
    response: { format: 'json' },
  };
  const res = JSON.parse(await post(`${PSA_BASE}/${table}`, JSON.stringify(query), 'application/json'));
  const rows: { key: string[]; values: string[] }[] = res.data ?? [];
  for (const g of geos) {
    for (const [code, key] of Object.entries(codeOf)) {
      out[g][key] = latestPsaMonth(rows.filter((r) => r.key[0] === g && r.key[1] === code), yearLabel);
    }
  }
  return out;
}

export type Candidate = {
  item: string;
  area: string;
  source: 'bantay_presyo' | 'psa' | 'doe';
  price: number;
  unit: string;
  as_of: string;
  detail: Record<string, unknown>;
};
// problems = a source/page failed (worth an alert). missing = a place simply
// has no figure for an item (normal: small markets don't sell everything).
export type SyncProblem = { item?: string; area: string; source: string; error: string };

// Gather every price we can for every place. Each source/category/table fails
// on its own, so one broken page never blocks the rest.
// `pdfText` turns PDF bytes into positioned text runs; the Edge Function passes
// one built on unpdf (kept out of this file so the Jest tests don't load it).
// Without it the DOE fuel source is skipped.
export async function collect(areas: AreaDef[], pdfText?: (pdf: Uint8Array) => Promise<PdfText[]>) {
  const candidates: Candidate[] = [];
  const problems: SyncProblem[] = [];
  const missing: string[] = [];
  const round = (n: number) => Math.round(n * 100) / 100;

  // ---- Bantay Presyo: one fetch per (region, category), then a median per place.
  const regions = [...new Set(areas.map((a) => a.bantay_region).filter((r): r is string => !!r))];
  const categories = [...new Set(Object.values(ITEMS).map((i) => i.bantay.category))];
  const tables: Record<string, Awaited<ReturnType<typeof fetchBantay>>> = {};
  await Promise.all(
    regions.flatMap((region) =>
      categories.map(async (cat) => {
        try {
          tables[`${region}:${cat}`] = await fetchBantay(cat, region);
        } catch (e) {
          problems.push({ area: `region ${region}`, source: `bantay_presyo:${cat}`, error: String(e) });
        }
      }),
    ),
  );
  for (const a of areas) {
    if (!a.bantay_region) continue;
    for (const [key, item] of Object.entries(ITEMS)) {
      const b = tables[`${a.bantay_region}:${item.bantay.category}`];
      if (!b) continue; // category fetch failed - already reported
      const found = marketPrices(b.table, item.bantay.row, a.markets.length ? a.markets : undefined);
      const m = median(found.map((f) => f.price));
      if (m === null) {
        missing.push(`${a.area}/${key}/bantay_presyo`);
        continue;
      }
      candidates.push({
        item: key,
        area: a.area,
        source: 'bantay_presyo',
        price: round(m * (item.multiplier ?? 1)),
        unit: item.unit,
        as_of: b.asOf,
        detail: { markets: found, source: 'DA Bantay Presyo', url: BANTAY_BASE },
      });
    }
  }

  // ---- PSA: one request per table covering every place at once.
  const psaAreas = areas.filter((a): a is AreaDef & { psa_geo: string } => !!a.psa_geo);
  const byTable: Record<string, { key: string; label: RegExp }[]> = {};
  for (const [key, item] of Object.entries(ITEMS)) {
    if (item.psa) (byTable[item.psa.table] ??= []).push({ key, label: item.psa.label });
  }
  await Promise.all(
    Object.entries(byTable).map(async ([table, wanted]) => {
      if (psaAreas.length === 0) return;
      let results: Awaited<ReturnType<typeof fetchPsaTable>>;
      try {
        results = await fetchPsaTable(table, wanted, psaAreas.map((a) => a.psa_geo));
      } catch (e) {
        problems.push({ area: '*', source: `psa:${table}`, error: String(e) });
        return;
      }
      for (const a of psaAreas) {
        for (const [key, r] of Object.entries(results[a.psa_geo] ?? {})) {
          if (r instanceof Error) problems.push({ item: key, area: a.area, source: 'psa', error: r.message });
          else if (!r) missing.push(`${a.area}/${key}/psa`);
          else
            candidates.push({
              item: key,
              area: a.area,
              source: 'psa',
              price: round(r.price * (ITEMS[key].multiplier ?? 1)),
              unit: ITEMS[key].unit,
              as_of: r.asOf,
              detail: { period: r.period, source: 'PSA OpenSTAT', url: `${PSA_BASE}/${table}` },
            });
        }
      }
    }),
  );

  // ---- DOE: newest weekly Mindanao fuel PDF, then a median per place.
  const doeAreas = areas.filter((a) => a.doe_cities?.length);
  if (pdfText && doeAreas.length) {
    try {
      const listing = await timedFetch(DOE_MINDANAO_URL);
      if (!listing.ok) throw new Error(`${DOE_MINDANAO_URL} → HTTP ${listing.status}`);
      const report = latestDoeReport(await listing.text());
      if (!report) throw new Error('no weekly report link found on the DOE Mindanao page');
      const pdf = await timedFetch(report.url, {}, 60_000);
      if (!pdf.ok) throw new Error(`${report.url} → HTTP ${pdf.status}`);
      const cities = parseDoeReport(await pdfText(new Uint8Array(await pdf.arrayBuffer())));
      for (const a of doeAreas) {
        for (const [key, fuel] of Object.entries(FUELS)) {
          const found = a.doe_cities!
            .map((c) => ({ city: c, price: cities[normCity(c)]?.[fuel.product] }))
            .filter((f): f is { city: string; price: number } => f.price !== undefined);
          const m = median(found.map((f) => f.price));
          if (m === null) {
            missing.push(`${a.area}/${key}/doe`);
            continue;
          }
          candidates.push({
            item: key,
            area: a.area,
            source: 'doe',
            price: round(m),
            unit: fuel.unit,
            as_of: report.asOf,
            detail: { cities: found, product: fuel.product, week: report.label, source: 'DOE Mindanao Field Office', url: report.url },
          });
        }
      }
    } catch (e) {
      problems.push({ area: '*', source: 'doe', error: String(e) });
    }
  }

  return { candidates, problems, missing };
}
