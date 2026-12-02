import { readFileSync } from 'fs';
import { join } from 'path';
import {
  ITEMS,
  parseBantayTable,
  marketPrices,
  median,
  parseBantayDate,
  latestPsaMonth,
  rejectReason,
  timedFetch,
  latestDoeReport,
  parseDoeReport,
  type PdfText,
} from './lib';

// Real Bantay Presyo responses for Region XI, saved 2026-10-06 (data dated
// 2026-09-08). If the DA changes its markup, refresh these and this test
// shows exactly what broke.
const fx = (f: string) => readFileSync(join(__dirname, '__fixtures__', f), 'utf8');
const head = fx('davao_meat_head.html'); // same market header for every category

describe('Bantay Presyo parsing', () => {
  const meat = parseBantayTable(head, fx('davao_meat_price.html'));
  const rice = parseBantayTable(head, fx('davao_rice_price.html'));
  const davao = ['BANKEROHAN PUBLIC MARKET', 'AGDAO PUBLIC MARKET'];

  test('reads market columns by header text', () => {
    expect(meat.markets[0]).toBe('BANKEROHAN PUBLIC MARKET');
    expect(meat.markets).toContain('AGDAO PUBLIC MARKET');
    expect(meat.markets).toHaveLength(10);
  });

  test('no market list = whole region: every market with a price', () => {
    expect(marketPrices(meat, ITEMS.pork_liempo_kg.bantay.row).length).toBe(9);
  });

  test('a single-market place (Tagum City) gets just that market', () => {
    expect(marketPrices(meat, ITEMS.pork_liempo_kg.bantay.row, ['TAGUM CITY PUBLIC MARKET'])).toEqual([
      { market: 'TAGUM CITY PUBLIC MARKET', price: 380 },
    ]);
  });

  test('picks only the named markets and skips N/A', () => {
    expect(marketPrices(meat, ITEMS.pork_liempo_kg.bantay.row, davao).map((x) => x.price)).toEqual([340, 420]);
    expect(marketPrices(meat, ITEMS.eggs_tray30.bantay.row, davao).map((x) => x.price)).toEqual([7.5, 9]);
    expect(marketPrices(rice, ITEMS.rice_kg.bantay.row, davao).map((x) => x.price)).toEqual([52, 40]);
  });

  test('throws (instead of saving junk) when the layout changes', () => {
    expect(() => parseBantayTable('<tr><th>Something else</th></tr>', fx('davao_meat_price.html'))).toThrow(/layout changed/);
  });
});

test('median', () => {
  expect(median([340, 420])).toBe(380);
  expect(median([3, 1, 2])).toBe(2);
  expect(median([])).toBeNull();
});

test('parseBantayDate', () => {
  expect(parseBantayDate(' September 08, 2026 ')).toBe('2026-09-08');
  expect(parseBantayDate('No available date')).toBeNull();
});

test('latestPsaMonth takes the newest published month, dated end-of-month', () => {
  const yearLabel = { '7': '2025', '8': '2026' };
  const data = [
    { key: ['112402000', '6', '7', '11'], values: ['370.00'] }, // Dec 2025
    { key: ['112402000', '6', '8', '7'], values: ['359.42'] }, // Aug 2026
    { key: ['112402000', '6', '8', '8'], values: ['348.17'] }, // Sep 2026
    { key: ['112402000', '6', '8', '9'], values: ['.'] }, // Oct 2026 not yet published
    { key: ['112402000', '6', '8', '12'], values: ['360.00'] }, // Annual - ignored
  ];
  expect(latestPsaMonth(data, yearLabel)).toEqual({ price: 348.17, asOf: '2026-09-30', period: 'september 2026' });
});

test('rejectReason guards against bad values', () => {
  const rice = ITEMS.rice_kg;
  const prev = { price: 50, asOf: '2026-09-01' };
  expect(rejectReason(rice, 52, '2026-09-02', prev)).toBeNull();
  expect(rejectReason(rice, 5200, '2026-09-02')).toMatch(/out of range/);
  expect(rejectReason(rice, 80, '2026-09-02', prev)).toMatch(/jumped 60%/);
  // Self-heals: the same move a week+ later is accepted as a real change.
  expect(rejectReason(rice, 80, '2026-09-12', prev)).toBeNull();
  // Produce may swing more than staples.
  expect(rejectReason(ITEMS.tomato_kg, 80, '2026-09-02', prev)).toBeNull();
  expect(rejectReason(ITEMS.tomato_kg, 90, '2026-09-02', prev)).toMatch(/jumped 80%/);
});

test('every item has a sane config', () => {
  const keys = Object.keys(ITEMS);
  expect(keys.length).toBeGreaterThanOrEqual(20);
  for (const k of keys) {
    const [lo, hi] = ITEMS[k].range;
    expect(lo).toBeGreaterThan(0);
    expect(hi).toBeGreaterThan(lo);
  }
});

describe('timedFetch (source time limit)', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  test('a server that never answers is cut off with a clear error', async () => {
    // Hangs until the request is aborted, like a stuck government server.
    global.fetch = jest.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
        }),
    ) as unknown as typeof fetch;
    await expect(timedFetch('http://example.test/slow', {}, 50)).rejects.toThrow('http://example.test/slow → timed out after 0.05s');
  });

  test('a normal reply passes through, with a time limit attached', async () => {
    const res = new Response('ok');
    const spy = jest.fn(async () => res);
    global.fetch = spy as unknown as typeof fetch;
    await expect(timedFetch('http://example.test/fast', { method: 'POST' }, 50)).resolves.toBe(res);
    const init = (spy.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.method).toBe('POST');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  test('other network errors are passed on unchanged', async () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(timedFetch('http://example.test/down')).rejects.toThrow('Failed to fetch');
  });
});

// Real DOE Mindanao data, saved 2026-11-11: the listing page's table and the
// text runs (unpdf) of the Davao Region pages of the "3-9 November 2026" PDF.
describe('DOE fuel prices', () => {
  const fx = (f: string) => readFileSync(join(__dirname, '__fixtures__', f), 'utf8');

  test('latest weekly report = newest week end across the listing', () => {
    expect(latestDoeReport(fx('doe_mindanao_listing.html'))).toEqual({
      url: 'https://d24qbtp4vooyzi.cloudfront.net/api/media/file/MFO%20LF%20Price%20Monitoring%20for%203-9%20November%202026.pdf?prefix=dev%2Fmedia',
      asOf: '2026-11-09',
      label: 'November 3 to 9',
    });
  });

  test('common prices per city, including wrapped names', () => {
    const r = parseDoeReport(JSON.parse(fx('doe_mindanao_2026-11-09.json')) as PdfText[]);
    expect(r['tagum city']).toMatchObject({ 'RON 91': 90.6, 'RON 95': 85.4, DIESEL: 95.4 });
    expect(r['davao city']).toMatchObject({ 'RON 91': 86.9, DIESEL: 95.5 });
    expect(r['tagum city']['KEROSENE']).toBeUndefined(); // "NONE" = no common price
    expect(Object.keys(r)).toContain('island garden city of samal');
    expect(Object.keys(r)).not.toContain('municipality davao city');
  });
});
