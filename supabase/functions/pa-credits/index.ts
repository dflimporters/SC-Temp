// pa-credits
// Price Adjustment credit memos: the person gives an invoice number, picks the lines the customer is being adjusted on and the new price;
// this works out (original price - new price) x quantity per line and creates a Credit Memo in Acumatica using the non-stock PRICE ADJUSTMENT
// item (so no stock moves), with the invoice number in the description and the product description copied into each line.
// It can then take the memo through Remove hold -> Approve -> Release. Applying the memo to the invoice is NOT done automatically.
//
// Safety:
//  - Live writes happen only when the secret RC_PROCESS_LIVE = 'on' (same switch as the RC and Bad Goods tools). Otherwise only previews.
//  - The connection can only make the exact writes allowed in engine.ts (writeAllowed): create ONE price-adjustment credit memo on hold, take the hold off, approve, release.
//  - The new price must be lower than the price charged, and the quantity cannot exceed the invoiced quantity.
//  - The same invoice line cannot be adjusted twice unless the person ticks "adjust again".
//  - Every run is logged in pa_credit_runs.
// Who can call it: a signed-in user whose email is in public.rc_access (Scott and Jane).
// Actions (POST JSON): me | find | preview | create | release
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { APPROVE_PATH, processMemo, writeAllowed, PA_ITEM, STEPS, type Acu, type Outcome, type R } from './engine.ts';
import { adjustable, calcPicks, createMemo, memoDescription, readInvoice, type Pick } from './pa.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const ACU = {
  base: 'https://dflimporters.acumatica.com', version: '24.200.001',
  // Same sign-in rule as rc-process and the back-order function: the ACU_LIVE_USERNAME / ACU_LIVE_PASSWORD pair if both are set,
  // otherwise the ACU_SHIPVIA_USERNAME / ACU_SHIPVIA_PASSWORD pair. Always the LIVE company (ACU_LIVE_TENANT), never ACU_SHIPVIA_TENANT (TEST).
  ...(Deno.env.get('ACU_LIVE_USERNAME') && Deno.env.get('ACU_LIVE_PASSWORD')
    ? { username: Deno.env.get('ACU_LIVE_USERNAME')!, password: Deno.env.get('ACU_LIVE_PASSWORD')!, source: 'ACU_LIVE_USERNAME' }
    : { username: Deno.env.get('ACU_SHIPVIA_USERNAME') ?? '', password: Deno.env.get('ACU_SHIPVIA_PASSWORD') ?? '', source: Deno.env.get('ACU_SHIPVIA_USERNAME') ? 'ACU_SHIPVIA_USERNAME' : 'none' }),
  tenant: Deno.env.get('ACU_LIVE_TENANT') ?? '', gapMs: 300,
};
const isLive = () => Deno.env.get('RC_PROCESS_LIVE') === 'on';
const approveEndpoint = (): string | null => { const r = Deno.env.get('RC_APPROVE_ENDPOINT') ?? ''; return /^[A-Za-z0-9_-]+\/[0-9.]+$/.test(r) ? r : null; };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

type Raw = (method: string, path: string, body?: unknown) => Promise<{ status: number; ok: boolean; text: string; data: any; location: string | null; ms: number }>;

// One Acumatica session: takes the shared lease, signs in, runs fn, always signs out and lets go of the lease.
async function withAcu<T>(job: string, lease: 'required' | 'optional', fn: (raw: Raw) => Promise<T>): Promise<T> {
  if (!ACU.username || !ACU.password || !ACU.tenant) throw new Error('Acumatica login is not set up (ACU_LIVE_USERNAME / ACU_LIVE_PASSWORD, or ACU_SHIPVIA_USERNAME / ACU_SHIPVIA_PASSWORD, plus ACU_LIVE_TENANT)');
  if (lease === 'required' && /test|sandbox|dev/i.test(ACU.tenant)) throw new Error(`Refusing to write: the Acumatica tenant is "${ACU.tenant}", which is not the live company.`);
  const holder = crypto.randomUUID();
  const until = Date.now() + (lease === 'required' ? 60_000 : 6_000);
  let leased = false;
  for (;;) {
    const { data, error } = await admin.rpc('acu_lease_take', { p_target: 'live', p_holder: holder, p_job: job });
    if (error) throw new Error(`lease: ${error.message}`);
    if (data) { leased = true; break; }
    if (Date.now() > until) { if (lease === 'required') throw new Error('Acumatica is busy with another job (the dispatch queue). Try again in a minute.'); break; }
    await sleep(lease === 'required' ? 2000 : 1000);
  }
  let cookie = ''; let last = 0; let renewed = Date.now();
  const pace = async () => {
    const wait = last + ACU.gapMs - Date.now(); if (wait > 0) await sleep(wait); last = Date.now();
    if (leased && Date.now() - renewed > 40_000) { renewed = Date.now(); await admin.rpc('acu_lease_take', { p_target: 'live', p_holder: holder, p_job: job }); }
  };
  try {
    await pace();
    const login = await fetch(`${ACU.base}/entity/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ name: ACU.username, password: ACU.password, tenant: ACU.tenant }) });
    if (!login.ok) throw new Error(`Acumatica sign-in failed (${login.status})`);
    cookie = login.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
    await login.body?.cancel();
    const raw: Raw = async (method, path, body) => {
      await pace();
      const url = path.startsWith('http') ? path : path.startsWith('/entity/') ? `${ACU.base}${path}` : `${ACU.base}/entity/Default/${ACU.version}${path}`;
      const t1 = Date.now();
      const res = await fetch(url, { method, headers: { Cookie: cookie, Accept: 'application/json', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await res.text(); let data: any = null; try { data = text ? JSON.parse(text) : null; } catch { data = text.slice(0, 500); }
      return { status: res.status, ok: res.ok, text, data, location: res.headers.get('Location'), ms: Date.now() - t1 };
    };
    try { return await fn(raw); }
    finally { try { await pace(); const lo = await fetch(`${ACU.base}/entity/auth/logout`, { method: 'POST', headers: { Cookie: cookie } }); await lo.body?.cancel(); } catch { /* ignore */ } }
  } finally { if (leased) await admin.rpc('acu_lease_drop', { p_target: 'live', p_holder: holder }); }
}

// The engine's view of Acumatica. Writes are limited to the allowlist; actions wait for long-running work to finish.
function acuFor(raw: Raw, live: boolean, approvePath: () => string | null): Acu {
  const asR = (r: { status: number; ok: boolean; data: any }): R => ({ status: r.status, ok: r.ok, data: r.data });
  const guard = (kind: 'put' | 'action', path: string, body: unknown) => {
    if (!live) throw new Error(`blocked: ${path} is a write and this is a preview`);
    if (!writeAllowed(kind, path, body, approvePath())) throw new Error(`blocked: ${kind.toUpperCase()} ${path} is not one of the writes this tool may make`);
  };
  return {
    get: async (p) => asR(await raw('GET', p)),
    put: async (p, b) => { guard('put', p, b); return asR(await raw('PUT', p, b)); },
    action: async (p, b) => {
      guard('action', p, b);
      const r = await raw('POST', p, b);
      if (r.status === 200 || r.status === 204) return { status: r.status, ok: true, data: r.data };
      if (r.status !== 202 || !r.location) return asR(r);
      const end = Date.now() + 90_000;                         // 202 + Location while it runs, 204 when done
      while (Date.now() < end) {
        await sleep(350);
        const pr = await raw('GET', r.location);
        if (pr.status === 204 || pr.status === 200) return { status: 200, ok: true, data: pr.data };
        if (pr.status !== 202) return asR(pr);
      }
      return { status: 408, ok: false, data: { message: 'Acumatica did not finish in time' } };
    },
  };
}

// The Approve action for Invoices and Memos in the custom endpoint (null if the admin has not added one yet).
async function findApprovePath(raw: Raw): Promise<{ path: string | null; invoiceActions: string[] }> {
  const ae = approveEndpoint(); if (!ae) return { path: null, invoiceActions: [] };
  const r = await raw('GET', `/entity/${ae}/swagger.json`);
  if (!r.ok) return { path: null, invoiceActions: [] };
  let paths: string[] = []; try { paths = Object.keys(JSON.parse(r.text)?.paths ?? {}); } catch { /* ignore */ }
  const invoiceActions = paths.filter(p => /^\/Invoice\/[A-Za-z]+$/.test(p));
  const hit = invoiceActions.find(p => /Approve/i.test(p));
  const full = hit ? `/entity/${ae}${hit}` : null;
  return { path: full && APPROVE_PATH.test(full) ? full : null, invoiceActions };
}

const customerName = async (id: string): Promise<string | null> => {
  if (!id) return null;
  const { data } = await admin.from('customers').select('customer_name').eq('customer_id', id).limit(1);
  return data?.[0]?.customer_name ?? null;
};
const REF = /^[A-Za-z0-9-]{3,20}$/;
const parsePicks = (x: unknown): Pick[] => (Array.isArray(x) ? x : []).slice(0, 40).map((p: any) => ({ lineNbr: Number(p?.lineNbr), newPrice: Number(p?.newPrice), qty: Number(p?.qty) }));

// Lines of this invoice already credited by an earlier price-adjustment memo made here.
async function earlier(invRef: string) {
  const { data } = await admin.from('pa_credit_runs').select('memo_ref,lines,outcome,started_at,by_name').eq('invoice_ref', invRef).not('memo_ref', 'is', null).order('started_at', { ascending: false }).limit(20);
  return (data ?? []).map(r => ({ memo_ref: r.memo_ref as string, lines: (r.lines ?? []) as any[], outcome: r.outcome as string, at: r.started_at as string, by: r.by_name as string }));
}

// First time only: keep the raw shape of an invoice and of an existing PRICE ADJUSTMENT memo, so the field names can be checked against Acumatica.
async function sampleOnce(raw: Raw, invRef: string, who: string) {
  const { data } = await admin.from('rc_probe').select('id').eq('kind', 'pa_sample_1').limit(1);
  if (data?.length) return;
  const inv = await raw('GET', `/Invoice?$filter=${encodeURIComponent(`Type eq 'Invoice' and ReferenceNbr eq '${invRef}'`)}&$expand=Details&$top=1`);
  const cm = await raw('GET', `/Invoice?$filter=${encodeURIComponent(`Type eq 'Credit Memo' and ReferenceNbr eq 'C092651'`)}&$expand=Details&$top=1`);
  await admin.from('rc_probe').insert({ kind: 'pa_sample_1', created_by_name: who, data: { invoice_status: inv.status, invoice: inv.data, price_adjustment_memo_status: cm.status, price_adjustment_memo: cm.data } });
}

async function find(ref: string, who: string) {
  const { inv, } = await withAcu('pa-credits find', 'optional', async (raw) => {
    const inv = await readInvoice(acuFor(raw, false, () => null), ref);
    try { await sampleOnce(raw, ref, who); } catch { /* the sample is a nice-to-have */ }
    return { inv };
  });
  if (!inv) return { found: false, message: `Invoice ${ref} was not found in Acumatica (looked for an invoice, not a credit memo or debit memo).` };
  const name = await customerName(inv.customerId);
  const prev = await earlier(ref);
  const done = new Set(prev.flatMap(p => (p.lines ?? []).map((l: any) => Number(l.lineNbr))));
  return {
    found: true, live_enabled: isLive(),
    invoice: { ref: inv.ref, status: inv.status, date: inv.date, customer_id: inv.customerId, customer_name: name, total: inv.total },
    lines: inv.lines.map(l => ({ ...l, adjustable: adjustable(l), already: done.has(l.lineNbr) })),
    earlier: prev,
  };
}

async function preview(ref: string, picks: Pick[]) {
  const inv = await withAcu('pa-credits preview', 'optional', async (raw) => readInvoice(acuFor(raw, false, () => null), ref));
  if (!inv) throw new Error(`Invoice ${ref} was not found in Acumatica.`);
  const calc = calcPicks(inv, picks);
  const prev = await earlier(ref); const done = new Set(prev.flatMap(p => (p.lines ?? []).map((l: any) => Number(l.lineNbr))));
  return { ...calc, description: memoDescription(ref), customer_id: inv.customerId, customer_name: await customerName(inv.customerId), repeats: calc.lines.filter(l => done.has(l.lineNbr)).map(l => l.lineNbr), live_enabled: isLive() };
}

type ApproveCache = { path: string | null; looked: boolean };
const finish = (id: string | undefined, patch: Record<string, unknown>) => admin.from('pa_credit_runs').update({ finished_at: new Date().toISOString(), ...patch }).eq('id', id);

// Takes an existing memo through Remove hold -> Approve -> Release inside an open Acumatica session.
async function release(raw: Raw, memoRef: string, runId: string | undefined, live: boolean): Promise<Outcome> {
  const cache: ApproveCache = { path: null, looked: false };
  return processMemo(acuFor(raw, live, () => cache.path), memoRef, {
    live, requireBad: false,
    getApprovePath: async () => { if (!cache.looked) { cache.looked = true; cache.path = (await findApprovePath(raw)).path; } return cache.path; },
  }, async (steps) => { await admin.from('pa_credit_runs').update({ steps }).eq('id', runId); });
}

async function create(ref: string, picks: Pick[], mode: string, again: boolean, who: string) {
  if (!isLive()) throw new Error('Live processing is switched off (RC_PROCESS_LIVE), so nothing can be created. Use Preview.');
  const { data: busy } = await admin.from('pa_credit_runs').select('id').eq('invoice_ref', ref).is('finished_at', null).gte('started_at', new Date(Date.now() - 150_000).toISOString()).limit(1);
  if (busy?.length) throw new Error('A credit memo for this invoice is being created right now. Wait a moment and check again.');
  const { data: run } = await admin.from('pa_credit_runs').insert({ invoice_ref: ref, by_name: who, mode, outcome: 'started' }).select('id').single();
  const runId = run?.id as string | undefined;
  try {
    return await withAcu(`pa-credits ${ref}`, 'required', async (raw) => {
      const acu = acuFor(raw, true, () => null);
      const inv = await readInvoice(acu, ref);
      if (!inv) throw new Error(`Invoice ${ref} was not found in Acumatica.`);
      const calc = calcPicks(inv, picks);
      const prev = await earlier(ref); const done = new Set(prev.flatMap(p => (p.lines ?? []).map((l: any) => Number(l.lineNbr))));
      const rep = calc.lines.filter(l => done.has(l.lineNbr));
      if (rep.length && !again) throw new Error(`Already adjusted by an earlier credit memo: ${rep.map(l => l.description).join(', ')}. Tick "adjust again" if you really need to credit it twice.`);
      await admin.from('pa_credit_runs').update({ customer_id: inv.customerId, customer_name: await customerName(inv.customerId), lines: calc.lines, subtotal: calc.subtotal }).eq('id', runId);
      const made = await createMemo(acu, inv, calc.lines);
      await admin.from('pa_credit_runs').update({ memo_ref: made.ref, total: made.total || calc.totalEst, outcome: 'created', message: `Credit memo ${made.ref} created On Hold.` }).eq('id', runId);
      if (mode !== 'release') { await finish(runId, { outcome: 'created', message: `Credit memo ${made.ref} created On Hold. Check it in Acumatica, then release it here.` }); return { status: 'created', memo_ref: made.ref, total: made.total, tax_total: made.taxTotal, subtotal: calc.subtotal, message: `Credit memo ${made.ref} created and left On Hold.` }; }
      const out = await release(raw, made.ref, runId, true);
      await finish(runId, { outcome: out.status === 'complete' ? 'complete' : 'created', message: out.message, steps: out.steps });
      return { status: out.status === 'complete' ? 'released' : out.status, memo_ref: made.ref, total: out.memo?.total ?? made.total, tax_total: made.taxTotal, subtotal: calc.subtotal, steps: out.steps, message: out.status === 'complete' ? `Credit memo ${made.ref} is released.` : `Credit memo ${made.ref} was created but not released: ${out.message}` };
    });
  } catch (e: any) {
    await finish(runId, { outcome: 'failed', message: String(e?.message ?? e).slice(0, 400) });
    throw e;
  }
}

// Release (remove hold, approve, release) a memo that this tool created earlier and left On Hold.
async function releaseExisting(memoRef: string, who: string) {
  if (!isLive()) throw new Error('Live processing is switched off (RC_PROCESS_LIVE).');
  const { data: mine } = await admin.from('pa_credit_runs').select('id,invoice_ref').eq('memo_ref', memoRef).limit(1);
  if (!mine?.length) throw new Error(`Credit memo ${memoRef} was not made by this tool, so it will not be touched here.`);
  const { data: run } = await admin.from('pa_credit_runs').insert({ invoice_ref: mine[0].invoice_ref, memo_ref: memoRef, by_name: who, mode: 'release', outcome: 'started' }).select('id').single();
  try {
    const out = await withAcu(`pa-credits ${memoRef}`, 'required', async (raw) => release(raw, memoRef, run?.id, true));
    await finish(run?.id, { outcome: out.status === 'complete' ? 'complete' : out.status, message: out.message, steps: out.steps });
    await admin.from('pa_credit_runs').update({ outcome: out.status === 'complete' ? 'complete' : 'created' }).eq('id', mine[0].id);
    return { status: out.status === 'complete' ? 'released' : out.status, memo_ref: memoRef, steps: out.steps, message: out.message };
  } catch (e: any) { await finish(run?.id, { outcome: 'failed', message: String(e?.message ?? e).slice(0, 400) }); throw e; }
}

async function recent() {
  const { data } = await admin.from('pa_credit_runs').select('invoice_ref,memo_ref,customer_name,total,subtotal,outcome,message,mode,by_name,started_at,finished_at').not('memo_ref', 'is', null).order('started_at', { ascending: false }).limit(40);
  const seen = new Set<string>(); return (data ?? []).filter(r => !seen.has(r.memo_ref) && !!seen.add(r.memo_ref));
}

// ------------------------------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST only' }, 405);
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: ud, error: ue } = jwt ? await admin.auth.getUser(jwt) : { data: null, error: true } as any;
  if (ue || !ud?.user) return json({ ok: false, error: 'Please sign in again.' }, 401);
  const email = (ud.user.email ?? '').toLowerCase();
  const { data: acc } = await admin.from('rc_access').select('email,display_name').eq('email', email).maybeSingle();
  if (!acc) return json({ ok: false, error: 'You do not have access to Price Adjustments.' }, 403);
  const { data: prof } = await admin.from('profiles').select('full_name').eq('id', ud.user.id).maybeSingle();
  const who = (prof?.full_name ?? acc.display_name ?? email) as string;
  let p: any = {}; try { p = await req.json(); } catch { /* empty */ }
  try {
    switch (p.action) {
      case 'me': return json({ ok: true, name: who, email, live_enabled: isLive(), item: PA_ITEM, steps: STEPS.map(([key, label]) => ({ key, label })), recent: await recent() });
      case 'find': { if (typeof p.ref !== 'string' || !REF.test(p.ref.trim())) return json({ ok: false, error: 'Enter an invoice number.' }, 400); return json({ ok: true, ...(await find(p.ref.trim(), who)) }); }
      case 'preview': { if (typeof p.ref !== 'string' || !REF.test(p.ref)) return json({ ok: false, error: 'Bad request' }, 400); return json({ ok: true, ...(await preview(p.ref, parsePicks(p.picks))) }); }
      case 'create': { if (typeof p.ref !== 'string' || !REF.test(p.ref)) return json({ ok: false, error: 'Bad request' }, 400); return json({ ok: true, ...(await create(p.ref, parsePicks(p.picks), p.mode === 'release' ? 'release' : 'hold', p.again === true, who)) }); }
      case 'release': { if (typeof p.memo_ref !== 'string' || !REF.test(p.memo_ref)) return json({ ok: false, error: 'Bad request' }, 400); return json({ ok: true, ...(await releaseExisting(p.memo_ref, who)) }); }
      case 'recent': return json({ ok: true, recent: await recent() });
      default: return json({ ok: false, error: `unknown action ${p.action}` }, 400);
    }
  } catch (e: any) {
    console.error('pa-credits', p.action, e);
    return json({ ok: false, error: String(e?.message ?? e).slice(0, 400) }, 400);
  }
});
