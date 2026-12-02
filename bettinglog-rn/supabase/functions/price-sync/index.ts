// Supabase Edge Function: price-sync (runs daily via pg_cron, see AI_CONTEXT.md).
// Reads the places to price from price_areas, fetches Bantay Presyo + PSA (+ the
// DOE Mindanao weekly fuel PDF) for
// all of them (lib.ts), sanity-checks every price against the same source's
// previous value, upserts the good ones into reference_prices, and writes one
// price_sync_log row per run.
//
// Auth: only callers sending one of the project's secret API keys
// (sb_secret_...) in the `apikey` header may run it - the pg_cron job does.
// Any named secret key is accepted, so a leaked key can be deleted and
// replaced in the dashboard without redeploying. Secret keys aren't JWTs, so
// the function is deployed with --no-verify-jwt and checks the key itself
// (Supabase's documented service-to-service pattern).
// `?dry=1` returns what it would write without writing.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { getDocumentProxy } from 'npm:unpdf@0.12.1';
import { FUELS, ITEMS, collect, rejectReason, type AreaDef, type Candidate, type PdfText } from './lib.ts';

// PDF bytes → positioned text runs, for the DOE fuel report.
async function pdfText(bytes: Uint8Array): Promise<PdfText[]> {
  const pdf = await getDocumentProxy(bytes);
  const out: PdfText[] = [];
  for (let page = 1; page <= pdf.numPages; page++) {
    const { items } = await (await pdf.getPage(page)).getTextContent();
    for (const i of items as { str?: string; transform: number[] }[])
      if (i.str?.trim()) out.push({ s: i.str, x: i.transform[4], y: i.transform[5], page });
  }
  return out;
}

// SUPABASE_SECRET_KEYS = JSON object of named secret keys, provided by the
// platform. SUPABASE_SECRET_KEY is the single-key fallback (local CLI).
function secretKeys(): string[] {
  try {
    const keys = Object.values(JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'));
    const valid = keys.filter((k): k is string => typeof k === 'string' && k.length > 0);
    if (valid.length) return valid;
  } catch {
    // fall through
  }
  const single = Deno.env.get('SUPABASE_SECRET_KEY');
  return single ? [single] : [];
}

Deno.serve(async (req) => {
  const key = req.headers.get('apikey') ?? '';
  if (!key || !secretKeys().includes(key)) {
    return new Response('Forbidden', { status: 403 });
  }
  // The caller's own (valid) secret key also grants DB access.
  const db = createClient(Deno.env.get('SUPABASE_URL')!, key);
  const dry = new URL(req.url).searchParams.get('dry') === '1';

  const { data: areas, error: areaErr } = await db
    .from('price_areas')
    .select('area, bantay_region, markets, psa_geo, doe_cities');
  if (areaErr || !areas?.length) {
    return Response.json({ ok: false, error: areaErr?.message ?? 'no price_areas rows' }, { status: 500 });
  }

  const { candidates, problems, missing } = await collect(areas as AreaDef[], pdfText);

  const { data: prev, error: prevErr } = await db
    .from('reference_prices')
    .select('item, area, source, price, as_of')
    .in('source', ['bantay_presyo', 'psa', 'doe']);
  if (prevErr) problems.push({ area: '*', source: 'db', error: prevErr.message });

  const saved: Candidate[] = [];
  const rejected: (Candidate & { reason: string })[] = [];
  for (const c of candidates) {
    const old = prev?.find((p) => p.item === c.item && p.area === c.area && p.source === c.source);
    if (old && old.as_of > c.as_of) continue; // never overwrite with older data
    const reason = rejectReason(
      ITEMS[c.item] ?? FUELS[c.item],
      c.price,
      c.as_of,
      old ? { price: Number(old.price), asOf: old.as_of } : undefined,
    );
    if (reason) rejected.push({ ...c, reason });
    else saved.push(c);
  }

  if (!dry && saved.length) {
    const { error } = await db
      .from('reference_prices')
      .upsert(saved.map((c) => ({ ...c, updated_at: new Date().toISOString() })));
    if (error) problems.push({ area: '*', source: 'db', error: error.message });
  }

  // Per place: how many prices were saved from each source.
  const perArea: Record<string, { bantay_presyo: number; psa: number; doe: number }> = {};
  for (const c of saved) (perArea[c.area] ??= { bantay_presyo: 0, psa: 0, doe: 0 })[c.source]++;

  const summary = {
    dry,
    places: areas.length,
    saved_count: saved.length,
    per_area: perArea,
    rejected: rejected.map((c) => `${c.area}/${c.item}/${c.source}=${c.price}: ${c.reason}`),
    problems,
    missing_count: missing.length, // place has no figure for an item - normal
  };
  const ok = problems.length === 0 && rejected.length === 0;
  if (!dry) await db.from('price_sync_log').insert({ ok, summary: { ...summary, missing } });

  return Response.json({ ok, ...summary });
});
