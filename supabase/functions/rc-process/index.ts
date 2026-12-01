// rc-process (Phase 2)
// Takes a CONFIRMED rc-check through Acumatica (receipt -> shipment -> credit memo -> released -> applied) using engine.ts.
//
// Safety:
//  - Live writes happen only when the secret RC_PROCESS_LIVE = 'on'. Otherwise `run` only previews (reads, no changes).
//  - There is no limit on the credit amount; a limit applies only if RC_PROCESS_MAX_TOTAL is set to a positive number.
//  - The connection can only make the exact writes on the allowlist in engine.ts (writeAllowed); anything else is blocked in code.
//  - Approve uses the custom endpoint named in RC_APPROVE_ENDPOINT (e.g. "DFL/1.0.001") once it exists; until then
//    a run stops at "waiting for approval".
//  - One run per check at a time (process_lock_at); every run is logged in rc_runs.
//
// Who can call it: a signed-in user whose email is in public.rc_access.
// Actions (POST JSON): discover | status | preview | run | queue | queue_status | cancel_queue   (and 'work', which only the scheduled job may call)
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { runProcess, STEPS, writeAllowed, type Acu, type Ctx, type Opts, type Outcome, type R, type StepKey } from './engine.ts';
import { canQueue, minutesFor, progressOf, RESUME_AFTER_MS, STALE_LOCK_MS } from './queue.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const ACU = {
  base: 'https://dflimporters.acumatica.com', version: '24.200.001',
  // Same sign-in rule as the back-order function (backorder-acu): the ACU_LIVE_USERNAME / ACU_LIVE_PASSWORD pair if both are set,
  // otherwise the ACU_SHIPVIA_USERNAME / ACU_SHIPVIA_PASSWORD pair. Always the LIVE company (ACU_LIVE_TENANT), never ACU_SHIPVIA_TENANT (TEST).
  ...(Deno.env.get('ACU_LIVE_USERNAME') && Deno.env.get('ACU_LIVE_PASSWORD')
    ? { username: Deno.env.get('ACU_LIVE_USERNAME')!, password: Deno.env.get('ACU_LIVE_PASSWORD')!, source: 'ACU_LIVE_USERNAME' }
    : { username: Deno.env.get('ACU_SHIPVIA_USERNAME') ?? '', password: Deno.env.get('ACU_SHIPVIA_PASSWORD') ?? '', source: Deno.env.get('ACU_SHIPVIA_USERNAME') ? 'ACU_SHIPVIA_USERNAME' : 'none' }),
  tenant: Deno.env.get('ACU_LIVE_TENANT') ?? '', gapMs: 300,
};
// Read fresh on every request, so changing a secret takes effect immediately (no restart needed).
const isLive = () => Deno.env.get('RC_PROCESS_LIVE') === 'on';
// No limit on the credit amount unless RC_PROCESS_MAX_TOTAL is set to a positive number.
const maxTotal = (): number => { const n = Number(Deno.env.get('RC_PROCESS_MAX_TOTAL')); return Number.isFinite(n) && n > 0 ? n : Infinity; };
const approveEndpoint = (): string | null => { const r = Deno.env.get('RC_APPROVE_ENDPOINT') ?? ''; return /^[A-Za-z0-9_-]+\/[0-9.]+$/.test(r) ? r : null; };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

type Raw = (method: string, path: string, body?: unknown) => Promise<{ status: number; ok: boolean; text: string; data: any; location: string | null; ms: number }>;

// One Acumatica session: takes the shared lease, signs in, runs fn, always signs out and lets go of the lease.
async function withAcu<T>(job: string, timings: Record<string, number | string>, lease: 'required' | 'optional', fn: (raw: Raw) => Promise<T>): Promise<T> {
  if (!ACU.username || !ACU.password || !ACU.tenant) throw new Error('Acumatica login is not set up (ACU_LIVE_USERNAME / ACU_LIVE_PASSWORD, or ACU_SHIPVIA_USERNAME / ACU_SHIPVIA_PASSWORD, plus ACU_LIVE_TENANT)');
  if (lease === 'required' && /test|sandbox|dev/i.test(ACU.tenant)) throw new Error(`Refusing to write: the Acumatica tenant is "${ACU.tenant}", which is not the live company.`);
  const holder = crypto.randomUUID();
  // Live runs WRITE, so they must hold the shared turn (wait up to a minute for the dispatch queue to finish).
  // Previews and the setup check only read, so they wait a few seconds and then read anyway.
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
    const t0 = Date.now();
    const login = await fetch(`${ACU.base}/entity/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ name: ACU.username, password: ACU.password, tenant: ACU.tenant }) });
    timings.login_ms = Date.now() - t0;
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
    finally { try { await pace(); const t2 = Date.now(); const lo = await fetch(`${ACU.base}/entity/auth/logout`, { method: 'POST', headers: { Cookie: cookie } }); await lo.body?.cancel(); timings.logout_ms = Date.now() - t2; } catch { /* ignore */ } }
  } finally { if (leased) await admin.rpc('acu_lease_drop', { p_target: 'live', p_holder: holder }); }
}

// The engine's view of Acumatica. Writes are limited to the allowlist; actions wait for long-running work to finish.
function acuFor(raw: Raw, approveEndpoint: string | null, live: boolean): Acu {
  const asR = (r: { status: number; ok: boolean; data: any }): R => ({ status: r.status, ok: r.ok, data: r.data });
  const guard = (kind: 'put' | 'action', path: string) => {
    if (!live) throw new Error(`blocked: ${path} is a write and this is a preview`);
    if (!writeAllowed(kind, path, approveEndpoint)) throw new Error(`blocked: ${kind.toUpperCase()} ${path} is not one of the writes this tool may make`);
  };
  return {
    get: async (p) => asR(await raw('GET', p)),
    put: async (p, b) => { guard('put', p); return asR(await raw('PUT', p, b)); },
    action: async (p, b) => {
      guard('action', p);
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

// ------------------------------------------------------------------------------------------------
// Processing
// ------------------------------------------------------------------------------------------------
const jamaicaToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Jamaica' }).format(new Date());

async function loadCtx(checkId: string) {
  const { data: row } = await admin.from('rc_checks').select('id,status,verdict,inputs,result,process_refs,process_status').eq('id', checkId).maybeSingle();
  if (!row) throw new Error('That check was not found.');
  if (row.status !== 'confirmed') throw new Error('Confirm the counts in the check first.');
  if (row.verdict === 'blocked') throw new Error('That check has blocking problems and cannot be processed.');
  const inp: any = row.inputs ?? {}; const res: any = row.result ?? {};
  const rc = inp.rc; const ref = inp.invoice?.ref;
  if (!rc?.nbr || !ref || !rc.customer_id || !Array.isArray(res.lines) || !res.lines.length) throw new Error('That check is missing the RC, invoice or lines it needs.');
  const ctx: Ctx = {
    rcNbr: rc.nbr, invoiceRef: ref, customerId: rc.customer_id,
    credit: res.lines.map((l: any) => ({ rc_line: l.line_nbr, credit_qty: Number(l.credit_qty ?? 0) })),
    estimate: Number(res.totals?.credit_estimate ?? 0), today: jamaicaToday(), refs: (row.process_refs ?? {}) as Ctx['refs'],
  };
  return { row, ctx };
}

async function processCheck(checkId: string, who: string, mode: 'preview' | 'live', upTo: StepKey | undefined): Promise<Outcome & { live_enabled: boolean }> {
  const { ctx } = await loadCtx(checkId);
  const live = mode === 'live' && isLive();
  const opts: Opts = { live, upTo, maxTotal: maxTotal(), approveEndpoint: approveEndpoint() };
  const { data: run } = await admin.from('rc_runs').insert({ check_id: checkId, by_name: who, mode: live ? 'live' : 'preview', up_to: upTo ?? null }).select('id').single();

  // One live run per check at a time.
  if (live) {
    const stale = new Date(Date.now() - 3 * 60_000).toISOString();
    const { data: got } = await admin.from('rc_checks').update({ process_lock_at: new Date().toISOString(), process_status: 'running' })
      .eq('id', checkId).or(`process_lock_at.is.null,process_lock_at.lt.${stale}`).select('id');
    if (!got?.length) {
      const out: Outcome = { status: 'refused', message: 'This check is already being processed. Wait a minute and look again.', steps: [], refs: ctx.refs, total_ms: 0 };
      await admin.from('rc_runs').update({ finished_at: new Date().toISOString(), outcome: out.status, message: out.message, steps: [] }).eq('id', run?.id);
      return { ...out, live_enabled: isLive() };
    }
  }
  const timings: Record<string, number | string> = {};
  let outcome: Outcome;
  try {
    outcome = await withAcu(`rc-process ${live ? 'run' : 'preview'} ${ctx.rcNbr}`, timings, live ? 'required' : 'optional', async (raw) =>
      runProcess(acuFor(raw, opts.approveEndpoint, live), ctx, opts, async (steps, refs) => {
        if (live) {
          await admin.from('rc_checks').update({ process_refs: refs, process_status: 'running' }).eq('id', checkId);
          await admin.from('rc_runs').update({ steps, refs }).eq('id', run?.id);
        }
      }));
  } catch (e: any) {
    outcome = { status: 'failed', message: String(e?.message ?? e).slice(0, 300), steps: [], refs: ctx.refs, total_ms: 0 };
  }
  const statusMap: Record<string, string | null> = { complete: 'done', waiting: 'waiting', stopped: 'partial', failed: 'failed', refused: null, preview: null };
  if (live) {
    await admin.from('rc_checks').update({ process_lock_at: null, process_refs: outcome.refs, process_status: statusMap[outcome.status] ?? null, processed_at: outcome.status === 'complete' ? new Date().toISOString() : null }).eq('id', checkId);
  }
  await admin.from('rc_runs').update({ finished_at: new Date().toISOString(), outcome: outcome.status, message: outcome.message, steps: outcome.steps, refs: outcome.refs, total_ms: outcome.total_ms }).eq('id', run?.id);
  return { ...outcome, live_enabled: isLive() };
}

async function status(checkId: string | null) {
  let last: any = null; let proc: any = null;
  if (checkId) {
    const { data } = await admin.from('rc_runs').select('id,started_at,mode,outcome,message,steps,total_ms,by_name').eq('check_id', checkId).order('started_at', { ascending: false }).limit(1);
    last = data?.[0] ?? null;
    const { data: c } = await admin.from('rc_checks').select('process_status,process_refs,processed_at').eq('id', checkId).maybeSingle();
    proc = c ?? null;
  }
  return { live_enabled: isLive(), max_total: Number.isFinite(maxTotal()) ? maxTotal() : null, approve_endpoint: !!approveEndpoint(), steps: STEPS.map(([key, label]) => ({ key, label })), last_run: last, process: proc };
}

// ------------------------------------------------------------------------------------------------
// Background queue: confirmed checks are put in the queue and one worker processes them one after another.
// The worker is kicked right away when something is queued, and by pg_cron every minute while anything waits.
// ------------------------------------------------------------------------------------------------
const WORKER_LOCK_MS = 150_000;     // one worker at a time; a lock older than this belongs to a worker that was cut off
const WORKER_BUDGET_MS = 55_000;    // do not START another check after this long (the one in progress takes ~1 min more)
const background = (p: Promise<unknown>) => { const er = (globalThis as any).EdgeRuntime; if (er?.waitUntil) er.waitUntil(p); else p.catch(() => {}); };

async function takeWorkerLock(holder: string): Promise<boolean> {
  const stale = new Date(Date.now() - WORKER_LOCK_MS).toISOString();
  const { data } = await admin.from('rc_worker').update({ locked_at: new Date().toISOString(), holder }).eq('id', 1).or(`locked_at.is.null,locked_at.lt.${stale}`).select('id');
  return !!data?.length;
}
const refreshWorkerLock = (holder: string) => admin.from('rc_worker').update({ locked_at: new Date().toISOString() }).eq('id', 1).eq('holder', holder);
const dropWorkerLock = (holder: string) => admin.from('rc_worker').update({ locked_at: null, holder: null }).eq('id', 1).eq('holder', holder);
const STOP_QUEUE = /busy with another job|sign-in failed|login is not set up|Refusing to write/i;   // problems with Acumatica itself, not with one check

async function workQueue(): Promise<void> {
  const holder = crypto.randomUUID();
  if (!(await takeWorkerLock(holder))) return;
  const t0 = Date.now();
  try {
    // A queued run that was cut off (the function stopped mid-check) goes back in the queue and resumes where it stopped.
    const cut = new Date(Date.now() - RESUME_AFTER_MS).toISOString();
    await admin.from('rc_checks').update({ process_status: 'queued' }).eq('process_status', 'running').not('queued_at', 'is', null).lt('process_lock_at', cut);
    const seen = new Set<string>();
    while (isLive() && Date.now() - t0 < WORKER_BUDGET_MS) {
      const { data: next } = await admin.from('rc_checks').select('id,queued_by').eq('process_status', 'queued').order('queued_at', { ascending: true }).limit(25);
      const pick = (next ?? []).find((r: any) => !seen.has(r.id));
      if (!pick) break;
      seen.add(pick.id);
      await refreshWorkerLock(holder);
      let out: Outcome | null = null;
      try { out = await processCheck(pick.id, pick.queued_by ?? 'Queue', 'live', undefined); }
      catch (e: any) { await admin.from('rc_checks').update({ process_status: 'failed', process_lock_at: null }).eq('id', pick.id); await admin.from('rc_runs').insert({ check_id: pick.id, by_name: pick.queued_by ?? 'Queue', mode: 'live', outcome: 'failed', message: String(e?.message ?? e).slice(0, 300), finished_at: new Date().toISOString() }); continue; }
      if (out.status === 'failed' && STOP_QUEUE.test(out.message ?? '')) {
        // Acumatica itself is the problem: put this one back and stop; the next minute's worker tries again.
        await admin.from('rc_checks').update({ process_status: 'queued' }).eq('id', pick.id);
        break;
      }
      if (out.status === 'refused') continue;     // being processed by someone else right now; it stays queued for the next worker
      await admin.from('rc_checks').update({ queued_at: null }).eq('id', pick.id).neq('process_status', 'queued');
    }
  } finally { await dropWorkerLock(holder); }
}

async function queueChecks(who: string, ids: string[] | null) {
  if (!isLive()) throw new Error('Live processing is switched off (RC_PROCESS_LIVE), so nothing can be queued.');
  const explicit = !!ids?.length;
  let q = admin.from('rc_checks').select('id,status,verdict,process_status,process_lock_at').eq('status', 'confirmed');
  q = explicit ? q.in('id', ids!) : q.or('process_status.is.null,process_status.in.(waiting,partial)');
  const { data: rows, error } = await q.limit(500);
  if (error) throw new Error(error.message);
  const ok: string[] = []; const skipped: { id: string; why: string }[] = [];
  for (const r of rows ?? []) { const c = canQueue(r as any, Date.now(), explicit); if (c.ok) ok.push(r.id); else skipped.push({ id: r.id, why: c.why ?? '' }); }
  if (ok.length) await admin.from('rc_checks').update({ process_status: 'queued', queued_at: new Date().toISOString(), queued_by: who }).in('id', ok);
  if (ok.length) background(workQueue());
  return { queued: ok.length, skipped, minutes: minutesFor(ok.length) };
}

async function cancelQueue() {
  const { data } = await admin.from('rc_checks').update({ process_status: null, queued_at: null, queued_by: null }).eq('process_status', 'queued').select('id');
  return { cancelled: data?.length ?? 0 };
}

async function queueStatus() {
  const since = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const cols = 'id,rc_nbr,customer_name,invoice_ref,verdict,process_status,process_lock_at,queued_at,queued_by,processed_at,process_refs,result,updated_at';
  const [open, done] = await Promise.all([
    admin.from('rc_checks').select(cols).eq('status', 'confirmed').or('process_status.is.null,process_status.in.(queued,running,failed,waiting,partial)').order('queued_at', { ascending: true, nullsFirst: false }).limit(300),
    admin.from('rc_checks').select(cols).eq('status', 'confirmed').eq('process_status', 'done').gte('processed_at', since).order('processed_at', { ascending: false }).limit(15),
  ]);
  const rows: any[] = [...(open.data ?? []), ...(done.data ?? [])];
  const need = rows.filter(r => ['queued', 'running', 'failed', 'waiting', 'partial'].includes(r.process_status)).map(r => r.id);
  const lastRun: Record<string, any> = {};
  if (need.length) {
    const { data: runs } = await admin.from('rc_runs').select('check_id,outcome,message,steps,total_ms,started_at,finished_at').in('check_id', need).eq('mode', 'live').order('started_at', { ascending: false }).limit(400);
    for (const r of runs ?? []) if (!lastRun[r.check_id]) lastRun[r.check_id] = r;
  }
  const now = Date.now();
  const items = rows.map(r => {
    const lr = lastRun[r.id];
    const stale = r.process_status === 'running' && (!r.process_lock_at || now - Date.parse(r.process_lock_at) > STALE_LOCK_MS);
    return {
      check_id: r.id, rc_nbr: r.rc_nbr, customer_name: r.customer_name, invoice_ref: r.invoice_ref, verdict: r.verdict,
      credit_estimate: Number(r.result?.totals?.credit_estimate ?? 0), process_status: stale ? 'queued' : r.process_status,
      blocked: r.verdict === 'blocked', queued_at: r.queued_at, queued_by: r.queued_by, processed_at: r.processed_at,
      message: ['failed', 'waiting', 'partial'].includes(r.process_status) ? lr?.message ?? null : null,
      progress: r.process_status === 'running' ? progressOf(lr?.steps) : null, total_ms: lr?.total_ms ?? null,
      refs: r.process_refs ?? null,
    };
  });
  const count = (f: (i: any) => boolean) => items.filter(f).length;
  const ready = (i: any) => i.process_status == null && !i.blocked;
  const { data: w } = await admin.from('rc_worker').select('locked_at').eq('id', 1).maybeSingle();
  const queuedN = count(i => i.process_status === 'queued');
  return {
    live_enabled: isLive(), items,
    counts: { ready: count(ready), queued: queuedN, running: count(i => i.process_status === 'running'), attention: count(i => ['failed', 'waiting', 'partial'].includes(i.process_status)), done: count(i => i.process_status === 'done') },
    worker_active: !!w?.locked_at && now - Date.parse(w.locked_at) < WORKER_LOCK_MS,
    minutes_left: queuedN ? minutesFor(queuedN) : 0,
  };
}

// ------------------------------------------------------------------------------------------------
// Read-only setup check (kept from step 1)
// ------------------------------------------------------------------------------------------------
const ENTITIES = ['SalesOrder', 'Shipment', 'Invoice', 'SalesInvoice', 'Payment'];
const WANTED_SHAPES = /(CreateReceipt|CreateShipment|ConfirmShipment|PrepareInvoice|PrepareSalesInvoice|ReleaseInvoice|ReleasePayment|OpenSalesOrder|UpdateIN|CorrectShipment|Approve|Reject|ReleaseFromHold|Hold)/i;
const SYSTEM_KEYS = ['id', 'rowNumber', 'note', 'custom', 'files', '_links', 'delete', 'NoteID'];
const val = (o: any, k: string) => { const x = o?.[k]; return x && typeof x === 'object' && 'value' in x ? x.value : (x ?? null); };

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
  for (const name of Object.keys(defs)) if (/^(Payment|Invoice|SalesInvoice|Shipment|SalesOrder)(Detail|Application|Approval|Package|s)?/.test(name) && name.length < 48) fields[name] = props(defs[name]);
  const actionShapes: Record<string, unknown> = {};
  for (const name of Object.keys(defs)) {
    if (!WANTED_SHAPES.test(name) || /Detail|Response|Entity$/.test(name) || fields[name]?.length) continue;
    const d = defs[name]; const all = props(d);
    const p = d?.properties?.parameters ?? (d?.allOf ?? []).map((x: any) => x?.properties?.parameters).find(Boolean);
    const inner = p?.$ref ? defs[refName(p)] : p;
    actionShapes[name] = { top: all, parameters: props(inner) };
  }
  return { n_paths: paths.length, actions, fields, actionShapes };
}
function shapeOf(o: any, pick: string[]) {
  const keys = Object.keys(o ?? {}).filter(k => !SYSTEM_KEYS.includes(k));
  const lists: Record<string, string[]> = {};
  for (const k of keys) if (Array.isArray(o[k])) lists[k] = Object.keys(o[k][0] ?? {}).filter(x => !SYSTEM_KEYS.includes(x));
  return { fields: keys.filter(k => !Array.isArray(o[k])), lists, sample: Object.fromEntries(pick.map(k => [k, val(o, k)])) };
}
async function discover(who: string) {
  const timings: Record<string, number | string> = {};
  const loginSource = ACU.source;
  const out: any = { when: new Date().toISOString(), base: ACU.base, version: ACU.version, by: who, samples: {} as any, approve_endpoint: approveEndpoint(), login: { username: ACU.username, source: loginSource, tenant: ACU.tenant } };
  const started = Date.now();
  const E = `/entity/Default/${ACU.version}`;
  await withAcu('rc-process setup check', timings, 'optional', async (raw) => {
    const r = await raw('GET', `${E}/swagger.json`);
    if (r.ok) { try { out.spec = summariseSpec(JSON.parse(r.text)); } catch (e: any) { out.spec_error = String(e?.message ?? e).slice(0, 120); } } else out.spec_error = r.text.slice(0, 200);
    // If the custom approval endpoint is set, check that it really offers Approve.
    const ae = approveEndpoint();
    if (ae) {
      const a = await raw('GET', `/entity/${ae}/swagger.json`);
      out.approve_endpoint_check = { status: a.status };
      if (a.ok) { try { const paths = Object.keys(JSON.parse(a.text)?.paths ?? {}); out.approve_endpoint_check.actions = paths.filter(p => /^\/(SalesOrder|Invoice|SalesInvoice)\/[A-Za-z]+$/.test(p)); } catch { /* ignore */ } }
    }
    for (const [label, path, pick] of [
      ['payment_access', `${E}/Payment?$filter=${encodeURIComponent("Type eq 'Credit Memo'")}&$top=1`, ['ReferenceNbr', 'Status']],
      ['sales_invoice_c092512', `${E}/SalesInvoice?$filter=${encodeURIComponent("ReferenceNbr eq 'C092512'")}&$top=1&$expand=Details,ApplicationsInvoice`, ['ReferenceNbr', 'Type', 'Status', 'Hold', 'CustomerID', 'Description', 'Amount', 'DetailTotal', 'TaxTotal', 'Balance']],
    ] as [string, string, string[]][]) {
      const g = await raw('GET', path);
      out.samples[label] = g.ok ? { status: g.status, ...shapeOf((JSON.parse(g.text) ?? [])[0] ?? {}, pick) } : { status: g.status, error: g.text.slice(0, 200) };
    }
  });
  out.timings = timings; out.total_ms = Date.now() - started;
  const { data: row, error } = await admin.from('rc_probe').insert({ kind: 'setup_check_4', created_by_name: who, data: out }).select('id').single();
  if (error) throw new Error(`could not save the result: ${error.message}`);
  return { id: row.id, summary: { login: out.login, spec_found: !!out.spec, approve_endpoint: approveEndpoint(), approve_endpoint_check: out.approve_endpoint_check ?? null, payment_access: out.samples.payment_access?.status, sales_invoice: out.samples.sales_invoice_c092512?.status, total_ms: out.total_ms } };
}

// ------------------------------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST only' }, 405);
  // The scheduled job (pg_cron) starts the queue worker with a private token kept in the vault; it returns at once and works in the background.
  const wt = req.headers.get('x-rc-worker');
  if (wt) {
    const { data: okTok } = await admin.rpc('rc_worker_token_ok', { p_token: wt });
    if (okTok !== true) return json({ ok: false, error: 'Not allowed.' }, 403);
    let wp: any = {}; try { wp = await req.json(); } catch { /* empty */ }
    if (wp.action !== 'work') return json({ ok: false, error: 'Not allowed.' }, 403);
    background(workQueue());
    return json({ ok: true, started: true }, 202);
  }
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: ud, error: ue } = jwt ? await admin.auth.getUser(jwt) : { data: null, error: true } as any;
  if (ue || !ud?.user) return json({ ok: false, error: 'Please sign in again.' }, 401);
  const email = (ud.user.email ?? '').toLowerCase();
  const { data: acc } = await admin.from('rc_access').select('email,display_name').eq('email', email).maybeSingle();
  if (!acc) return json({ ok: false, error: 'You do not have access.' }, 403);
  const { data: prof } = await admin.from('profiles').select('full_name').eq('id', ud.user.id).maybeSingle();
  const who = (prof?.full_name ?? acc.display_name ?? email) as string;
  let p: any = {}; try { p = await req.json(); } catch { /* empty */ }
  const uuid = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x);
  const upTo = STEPS.some(s => s[0] === p.up_to) ? p.up_to as StepKey : undefined;
  try {
    switch (p.action) {
      case 'discover': return json({ ok: true, ...(await discover(who)) });
      case 'status': return json({ ok: true, ...(await status(uuid(p.check_id) ? p.check_id : null)) });
      case 'preview': if (!uuid(p.check_id)) return json({ ok: false, error: 'Bad request' }, 400); return json({ ok: true, ...(await processCheck(p.check_id, who, 'preview', undefined)) });
      case 'run': {
        if (!uuid(p.check_id)) return json({ ok: false, error: 'Bad request' }, 400);
        const out = await processCheck(p.check_id, who, 'live', upTo);
        return json({ ok: true, ...out, note: isLive() ? undefined : 'Live processing is switched off, so this was a preview. Nothing was changed in Acumatica.' });
      }
      case 'queue': return json({ ok: true, ...(await queueChecks(who, Array.isArray(p.check_ids) ? p.check_ids.filter(uuid) : null)) });
      case 'queue_status': return json({ ok: true, ...(await queueStatus()) });
      case 'cancel_queue': return json({ ok: true, ...(await cancelQueue()) });
      default: return json({ ok: false, error: `unknown action ${p.action}` }, 400);
    }
  } catch (e: any) {
    console.error('rc-process', p.action, e);
    return json({ ok: false, error: String(e?.message ?? e).slice(0, 300) }, 500);
  }
});
