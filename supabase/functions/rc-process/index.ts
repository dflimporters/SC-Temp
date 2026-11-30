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
const WANTED_SHAPES = /(CreateReceipt|CreateShipment|ConfirmShipment|PrepareInvoice|PrepareSalesInvoice|ReleaseInvoice|ReleasePayment|OpenSalesOrder|UpdateIN|CorrectShipment|Approve|Reject|ReleaseFromHold|Hold)/i;
const SYSTEM_KEYS = ['id', 'rowNumber', 'note', 'custom', 'files', '_links', 'delete', 'NoteID'];
const val = (o: any, k: string) => { const x = o?.[k]; return x && typeof x === 'object' && 'value' in x ? x.value : (x ?? null); };

// Acumatica describes entities with allOf, so follow it to collect the real property names.
function summariseSpec(spec: any) {
  const paths = Object.keys(spec?.paths ?? {});
  const defs: Record<string, any> = spec?.definitions ?? spec?.components?.schemas ?? {};
  const refName = (r: any) => String(r?.$ref ?? '').split('/').pop() as string;
  const props = (d: any, depth = 0): string[] => {
    if (!d || depth > 5) return [];
    let out = Object.keys(d.properties ?? {});
    for (const part of d.allOf ?? []) out = out.concat(props(part.$ref ? defs[refName(part)] : part, depth + 1));
    return [...new Set(out)].filter(k => !SYSTEM_KEYS.includes(k));
  };
  const actions: Record<string, string[]> = {};
  for (const e of ENTITIES) actions[e] = paths.filter(p => p.startsWith(`/${e}/`) && !p.includes('{')).map(p => p.slice(e.length + 2));
  const fields: Record<string, string[]> = {};
  for (const name of Object.keys(defs)) if (/^(Payment|Invoice|Shipment|SalesOrder)(Detail|Application|Approval|Package|s)?/.test(name) && name.length < 48) fields[name] = props(defs[name]);
  const actionShapes: Record<string, unknown> = {};
  for (const name of Object.keys(defs)) {
    if (!WANTED_SHAPES.test(name) || /Detail|Response|Entity$/.test(name) || fields[name]?.length) continue;
    const d = defs[name]; const all = props(d);
    const p = d?.properties?.parameters ?? (d?.allOf ?? []).map((x: any) => x?.properties?.parameters).find(Boolean);
    const inner = p?.$ref ? defs[refName(p)] : p;
    actionShapes[name] = { top: all, parameters: props(inner) };
  }
  // Exactly what each action we will call expects (its parameters), read from the request body in the API description.
  const merged = (s: any, depth = 0): Record<string, any> => {
    if (!s || depth > 5) return {};
    if (s.$ref) return merged(defs[refName(s)], depth + 1);
    let o: Record<string, any> = { ...(s.properties ?? {}) };
    for (const part of s.allOf ?? []) o = { ...o, ...merged(part, depth + 1) };
    return o;
  };
  const describe = (s: any, depth = 0): any => {
    if (!s || depth > 4) return '...';
    if (s.$ref) return describe(defs[refName(s)], depth + 1);
    const m = merged(s);
    if (Object.keys(m).length) return Object.fromEntries(Object.entries(m).filter(([k]) => !SYSTEM_KEYS.includes(k)).map(([k, v]) => [k, describe(v, depth + 1)]));
    return s.type ?? 'any';
  };
  const pathSchemas: Record<string, unknown> = {};
  for (const p of ['/SalesOrder/SalesOrderCreateReceipt', '/SalesOrder/SalesOrderCreateShipment', '/SalesOrder/OpenSalesOrder', '/SalesOrder/PrepareSalesInvoice', '/Shipment/ConfirmShipment', '/Shipment/PrepareInvoice', '/Shipment/UpdateIN', '/Invoice/ReleaseInvoice', '/Payment/ReleasePayment']) {
    const op = spec?.paths?.[p]?.post;
    if (!op) { pathSchemas[p] = 'no such action'; continue; }
    const body = op.requestBody?.content?.['application/json']?.schema ?? (op.parameters ?? []).find((x: any) => x.in === 'body')?.schema;
    const m = merged(body);
    pathSchemas[p] = { top: Object.keys(m), parameters: m.parameters ? describe(m.parameters) : null, responses: Object.keys(op.responses ?? {}) };
  }
  return { n_paths: paths.length, actions, fields, actionShapes, pathSchemas };
}

// A real document, read-only: what are its fields and which of them hold lists?
function shapeOf(o: any, pick: string[]) {
  const keys = Object.keys(o ?? {}).filter(k => !SYSTEM_KEYS.includes(k));
  const lists: Record<string, string[]> = {};
  for (const k of keys) if (Array.isArray(o[k])) lists[k] = Object.keys(o[k][0] ?? {}).filter(x => !SYSTEM_KEYS.includes(x));
  return { fields: keys.filter(k => !Array.isArray(o[k])), lists, sample: Object.fromEntries(pick.map(k => [k, val(o, k)])) };
}

async function discover(who: string) {
  const timings: Record<string, number | string> = {};
  const out: any = { when: new Date().toISOString(), base: ACU.base, version: ACU.version, by: who, attempts: [] as any[], samples: {} as any };
  const started = Date.now();
  const sample = await admin.from('sales_orders').select('order_nbr').eq('order_type', 'RC').eq('status', 'On Hold').order('order_date', { ascending: false }).limit(1);
  const rcNbr: string | null = sample.data?.[0]?.order_nbr ?? null;
  out.sample_rc = rcNbr;
  const E = `/entity/Default/${ACU.version}`;

  await withAcuRead(timings, async (get) => {
    const r = await get(`${E}/swagger.json`, 'swagger');
    const a: any = { label: 'swagger', status: r.status, bytes: r.text.length };
    if (r.ok) { try { out.spec = summariseSpec(JSON.parse(r.text)); a.parsed = true; } catch (e: any) { a.parse_error = String(e?.message ?? e).slice(0, 120); } } else a.error = r.text.slice(0, 200);
    out.attempts.push(a);

    // Real documents (read-only samples) so the field names are certain.
    const samples: [string, string, string[]][] = [
      ['rc', rcNbr ? `${E}/SalesOrder?$filter=${encodeURIComponent(`OrderType eq 'RC' and OrderNbr eq '${rcNbr}'`)}&$top=1&$expand=Details` : '', ['OrderNbr', 'Status', 'Hold', 'Approved', 'OrderTotal', 'TaxTotal']],
      ['receipt_shipment', `${E}/Shipment?$filter=${encodeURIComponent("Operation eq 'Receipt'")}&$top=1&$expand=Details`, ['ShipmentNbr', 'Type', 'Operation', 'Status', 'Hold', 'ControlQty', 'ShippedQty', 'Description', 'WarehouseID']],
      ['credit_memo', `${E}/Invoice?$filter=${encodeURIComponent("Type eq 'Credit Memo' and Status eq 'Open'")}&$top=1&$expand=Details`, ['ReferenceNbr', 'Type', 'Status', 'Hold', 'Amount', 'Balance', 'Description', 'TaxTotal', 'DetailTotal', 'PostPeriod']],
      ['credit_memo_payment', `${E}/Payment?$filter=${encodeURIComponent("Type eq 'Credit Memo'")}&$top=1&$expand=DocumentsToApply`, ['ReferenceNbr', 'Type', 'Status', 'Hold', 'PaymentAmount', 'AppliedToDocuments', 'UnappliedBalance']],
    ];
    for (const [label, path, pick] of samples) {
      if (!path) { out.samples[label] = { skipped: 'no sample available' }; continue; }
      const g = await get(path, `sample_${label}`);
      if (!g.ok) { out.samples[label] = { status: g.status, error: g.text.slice(0, 300) }; continue; }
      try { out.samples[label] = { status: g.status, ...shapeOf(JSON.parse(g.text)?.[0] ?? {}, pick) }; } catch (e: any) { out.samples[label] = { parse_error: String(e?.message ?? e).slice(0, 120) }; }
    }
    // Credit memos in this API may show their applications under a different detail name; try the ones the spec hinted at.
    const g2 = await get(`${E}/Invoice?$filter=${encodeURIComponent("Type eq 'Credit Memo' and Status eq 'Open'")}&$top=1&$expand=Applications`, 'sample_credit_memo_apps');
    out.samples.credit_memo_applications_expand = { status: g2.status, text: g2.ok ? undefined : g2.text.slice(0, 200), ...(g2.ok ? shapeOf(JSON.parse(g2.text)?.[0] ?? {}, ['ReferenceNbr']) : {}) };
  });
  out.timings = timings; out.total_ms = Date.now() - started;
  const { data: row, error } = await admin.from('rc_probe').insert({ kind: 'setup_check_3', created_by_name: who, data: out }).select('id').single();
  if (error) throw new Error(`could not save the result: ${error.message}`);
  return { id: row.id, summary: { spec_found: !!out.spec, sample_rc: rcNbr, timings_ms: { login: timings.login_ms, logout: timings.logout_ms, total: out.total_ms, swagger: timings.get_swagger_ms } } };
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
