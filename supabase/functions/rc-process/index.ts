// rc-process (Phase 2, step 1: READ-ONLY setup check)
// Asks Acumatica what the API supports (actions and field names for Sales Orders, Shipments, Invoices and Payments),
// how fast it answers, and saves the findings to public.rc_probe so the processing steps can be built against facts.
// This version cannot write to Acumatica: the client below can only GET (plus sign-in/sign-out).
//
// Who can call it: a signed-in user whose email is in public.rc_access.
// Actions (POST JSON): discover
import { createClient } from 'jsr:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const ACU = {
  base: 'https://dflimporters.acumatica.com', version: '24.200.001',
  username: Deno.env.get('ACU_LIVE_USERNAME') ?? Deno.env.get('ACU_SHIPVIA_USERNAME') ?? '',
  password: Deno.env.get('ACU_LIVE_PASSWORD') ?? Deno.env.get('ACU_SHIPVIA_PASSWORD') ?? '',
  tenant: Deno.env.get('ACU_LIVE_TENANT') ?? '', gapMs: 400,
};

type Get = (path: string, label: string) => Promise<{ status: number; ok: boolean; text: string; ms: number }>;

// One Acumatica session: takes the shared lease, signs in, runs fn with a GET-only helper, always signs out.
async function withAcuRead<T>(timings: Record<string, number | string>, fn: (get: Get) => Promise<T>): Promise<T> {
  if (!ACU.username || !ACU.password || !ACU.tenant) throw new Error('Acumatica login is not set up (ACU_LIVE_*)');
  const holder = crypto.randomUUID();
  const until = Date.now() + 30_000;
  for (;;) {
    const { data, error } = await admin.rpc('acu_lease_take', { p_target: 'live', p_holder: holder, p_job: 'rc-process setup check' });
    if (error) throw new Error(`lease: ${error.message}`);
    if (data) break;
    if (Date.now() > until) throw new Error('Acumatica is busy with another job. Try again in a minute.');
    await new Promise(r => setTimeout(r, 2000));
  }
  let cookie = ''; let last = 0;
  const pace = async () => { const w = last + ACU.gapMs - Date.now(); if (w > 0) await new Promise(r => setTimeout(r, w)); last = Date.now(); };
  try {
    await pace();
    const t0 = Date.now();
    const login = await fetch(`${ACU.base}/entity/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ name: ACU.username, password: ACU.password, tenant: ACU.tenant }) });
    timings.login_ms = Date.now() - t0;
    if (!login.ok) throw new Error(`Acumatica sign-in failed (${login.status})`);
    cookie = login.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
    await login.body?.cancel();
    const get: Get = async (path, label) => {
      await pace();
      const t1 = Date.now();
      const res = await fetch(`${ACU.base}${path}`, { method: 'GET', headers: { Cookie: cookie, Accept: 'application/json' } });
      const text = await res.text();
      const ms = Date.now() - t1; timings[`get_${label}_ms`] = ms;
      return { status: res.status, ok: res.ok, text, ms };
    };
    try { return await fn(get); }
    finally {
      try { await pace(); const t2 = Date.now(); const lo = await fetch(`${ACU.base}/entity/auth/logout`, { method: 'POST', headers: { Cookie: cookie } }); await lo.body?.cancel(); timings.logout_ms = Date.now() - t2; } catch { /* ignore */ }
    }
  } finally { await admin.rpc('acu_lease_drop', { p_target: 'live', p_holder: holder }); }
}

const ENTITIES = ['SalesOrder', 'Shipment', 'Invoice', 'Payment'];
const ACTION_WORDS = /(Shipment|Receipt|Invoice|Release|Hold|Approve|Reject|Confirm|Correct|Update|Prepare|Create|Apply|Reverse|Void)/i;
const val = (o: any, k: string) => { const x = o?.[k]; return x && typeof x === 'object' && 'value' in x ? x.value : (x ?? null); };

function summariseSpec(spec: any) {
  const paths = Object.keys(spec?.paths ?? {});
  const defs: Record<string, any> = spec?.definitions ?? spec?.components?.schemas ?? {};
  const actions: Record<string, string[]> = {};
  for (const e of ENTITIES) actions[e] = paths.filter(p => p.startsWith(`/${e}/`) && !p.includes('{')).map(p => p.slice(e.length + 2));
  const props = (d: any) => Object.keys(d?.properties ?? {}).filter(k => !['id', 'rowNumber', 'note', 'custom', 'files', '_links', 'delete'].includes(k));
  const fields: Record<string, string[]> = {};
  for (const name of Object.keys(defs)) {
    if (ENTITIES.some(e => name === e || name === `${e}Detail` || name.startsWith(`${e}Detail`) || name === `${e}Applications` ) || /^(Payment|Invoice|Shipment|SalesOrder)(Detail|Application|Approval|Package)/.test(name)) fields[name] = props(defs[name]);
  }
  // Action request shapes (their parameters), e.g. CreateShipment, ConfirmShipment, ReleaseFromHold
  const actionShapes: Record<string, unknown> = {};
  for (const name of Object.keys(defs)) {
    if (ACTION_WORDS.test(name) && !fields[name] && !/Detail|Response|Entity$/.test(name)) {
      const d = defs[name]; const p = d?.properties?.parameters;
      const inner = p?.$ref ? defs[String(p.$ref).split('/').pop() as string] : p;
      actionShapes[name] = { top: props(d), parameters: props(inner) };
      if (Object.keys(actionShapes).length > 80) break;
    }
  }
  return { n_paths: paths.length, actions, fields, actionShapes };
}

async function discover(who: string) {
  const timings: Record<string, number | string> = {};
  const out: any = { when: new Date().toISOString(), base: ACU.base, version: ACU.version, by: who, attempts: [] as any[] };
  const started = Date.now();
  const sample = await admin.from('sales_orders').select('order_nbr').eq('order_type', 'RC').eq('status', 'On Hold').order('order_date', { ascending: false }).limit(1);
  const rcNbr: string | null = sample.data?.[0]?.order_nbr ?? null;
  out.sample_rc = rcNbr;

  await withAcuRead(timings, async (get) => {
    // 1. the API's own description (actions and field names)
    for (const [label, path] of [['swagger', `/entity/Default/${ACU.version}/swagger.json`], ['swagger_company', `/entity/Default/${ACU.version}/swagger.json?company=${encodeURIComponent(ACU.tenant)}`]] as const) {
      const r = await get(path, label);
      const a: any = { label, status: r.status, bytes: r.text.length };
      if (r.ok) { try { out.spec = summariseSpec(JSON.parse(r.text)); a.parsed = true; } catch (e: any) { a.parse_error = String(e?.message ?? e).slice(0, 120); } }
      else a.error = r.text.slice(0, 200);
      out.attempts.push(a);
      if (out.spec) break;
    }
    // 2. one real RC, read-only: the shape of its lines and its approval state
    if (rcNbr) {
      const f = encodeURIComponent(`OrderType eq 'RC' and OrderNbr eq '${rcNbr}'`);
      const base = `/entity/Default/${ACU.version}/SalesOrder?$filter=${f}&$top=1`;
      const r1 = await get(`${base}&$expand=Details`, 'rc_details');
      if (r1.ok) {
        try {
          const o = JSON.parse(r1.text)?.[0] ?? {}; const d0 = o.Details?.[0] ?? {};
          out.rc_shape = { header_fields: Object.keys(o).filter(k => !['custom', 'files', '_links', 'id', 'rowNumber', 'note', 'Details'].includes(k)),
            status: val(o, 'Status'), hold: val(o, 'Hold'), approved: val(o, 'Approved'),
            detail_fields: Object.keys(d0).filter(k => !['custom', 'files', '_links', 'id', 'rowNumber', 'note'].includes(k)),
            detail_sample: Object.fromEntries(['InventoryID', 'OrderQty', 'UOM', 'UnitPrice', 'FreeItem', 'InvoiceNbr', 'WarehouseID', 'LineNbr'].map(k => [k, val(d0, k)])) };
        } catch (e: any) { out.rc_shape = { parse_error: String(e?.message ?? e).slice(0, 120) }; }
      } else out.rc_shape = { status: r1.status, error: r1.text.slice(0, 200) };
      const r2 = await get(`${base}&$expand=Approvals`, 'rc_approvals');
      out.rc_approvals_probe = { status: r2.status, sample: r2.text.slice(0, 600) };
    }
  });
  out.timings = timings; out.total_ms = Date.now() - started;
  const { data: row, error } = await admin.from('rc_probe').insert({ kind: 'setup_check', created_by_name: who, data: out }).select('id').single();
  if (error) throw new Error(`could not save the result: ${error.message}`);
  const sp = out.spec;
  return { id: row.id, summary: {
    spec_found: !!sp, actions: sp?.actions ?? null, rc_status: out.rc_shape?.status ?? null, sample_rc: rcNbr,
    timings_ms: { login: timings.login_ms, logout: timings.logout_ms, total: out.total_ms, swagger: timings.get_swagger_ms, rc_read: timings.get_rc_details_ms },
  } };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST only' }, 405);
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: ud, error: ue } = jwt ? await admin.auth.getUser(jwt) : { data: null, error: true } as any;
  if (ue || !ud?.user) return json({ ok: false, error: 'Please sign in again.' }, 401);
  const email = (ud.user.email ?? '').toLowerCase();
  const { data: acc } = await admin.from('rc_access').select('email').eq('email', email).maybeSingle();
  if (!acc) return json({ ok: false, error: 'You do not have access.' }, 403);
  const { data: prof } = await admin.from('profiles').select('full_name').eq('id', ud.user.id).maybeSingle();
  const who = (prof?.full_name ?? email) as string;
  let p: any = {}; try { p = await req.json(); } catch { /* empty */ }
  try {
    switch (p.action) {
      case 'discover': return json({ ok: true, ...(await discover(who)) });
      default: return json({ ok: false, error: `unknown action ${p.action}` }, 400);
    }
  } catch (e: any) {
    console.error('rc-process', p.action, e);
    return json({ ok: false, error: String(e?.message ?? e).slice(0, 300) }, 500);
  }
});
