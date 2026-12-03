// bg-credits
// Bad Goods Credits: finds the credit memos in Acumatica's "Invoices and Memos" that have a line mentioning "bad" (Bad Goods ...)
// and takes them through Remove hold -> Approve -> Release (not applied to an invoice), using engine.ts.
//
// Safety:
//  - Live writes happen only when the secret RC_PROCESS_LIVE = 'on' (the same switch as the RC processing). Otherwise `run` only previews.
//  - The connection can only make the exact writes allowed in engine.ts (writeAllowed); anything else is blocked in code.
//  - The Approve action is the Invoice-entity approve action found in the custom endpoint named in RC_APPROVE_ENDPOINT (e.g. "DFL/1.0.001").
//  - Every run is logged in bg_credit_runs.
//
// Who can call it: a signed-in user whose email is in public.rc_access (Scott and Jane).
// No two Bad Goods credit memos may carry the same number (the number after "Bad Goods") within 2 years. A background history scan reads every
// credit memo of the last 3 years into bg_credit_numbers; memos whose number repeats are flagged in the list and refused when processed.
// Actions (POST JSON): me | list | run | queue | queue_status | cancel_queue | discover   (and 'work', which only the scheduled job may call)
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { APPROVE_PATH, extractNumbers, findConflicts, halfMonthWindows, listMemos, processMemo, readWindow, writeAllowed, DUP_DAYS, STEPS, type Acu, type Memo, type NumRow, type Outcome, type R, type StepLog } from './engine.ts';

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

const recentCutoff = () => new Date(Date.now() - 3 * 86_400_000).toISOString();

// ------------------------------------------------------------------------------------------------
// History scan + duplicate numbers
// ------------------------------------------------------------------------------------------------
const HISTORY_DAYS = 1100;                                   // about 3 years, so even an old pending memo can be compared with the 2 years around it
const jmToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Jamaica' }).format(new Date());

async function ensureWindows() {
  const wins = halfMonthWindows(jmToday(), HISTORY_DAYS);
  await admin.from('bg_harvest_windows').upsert(wins.map(w => ({ from_date: w.from, to_date: w.to })), { onConflict: 'from_date', ignoreDuplicates: true });
  // the two newest windows change all the time, so they are read again when older than 30 minutes
  await admin.from('bg_harvest_windows').update({ done_at: null }).in('from_date', wins.slice(0, 2).map(w => w.from)).lt('done_at', new Date(Date.now() - 30 * 60_000).toISOString());
}
async function historyStatus() {
  const [t, never, todo, err] = await Promise.all([
    admin.from('bg_harvest_windows').select('from_date', { count: 'exact', head: true }),
    admin.from('bg_harvest_windows').select('from_date', { count: 'exact', head: true }).is('memos', null),
    admin.from('bg_harvest_windows').select('from_date', { count: 'exact', head: true }).is('done_at', null),
    admin.from('bg_harvest_windows').select('error').not('error', 'is', null).order('attempted_at', { ascending: false }).limit(1),
  ]);
  const total = t.count ?? 0, missing = never.count ?? 0;
  return { total, done: total - missing, complete: total > 0 && missing === 0, working: (todo.count ?? 0) > 0, error: err.data?.[0]?.error ?? null };
}
const numberRow = (m: Memo) => ({ ref: m.ref, doc_date: m.date, status: m.status, customer_id: m.customerId, numbers: extractNumbers(m.badLines), bad_lines: m.badLines.slice(0, 10), scanned_at: new Date().toISOString() });

// Reads windows that are still to do (newest first) until the time budget is used; each window is written to bg_credit_numbers.
async function harvestStep(budgetMs: number, holder: string): Promise<void> {
  if (budgetMs < 15_000) return;
  const t0 = Date.now();
  const { data: pending } = await admin.from('bg_harvest_windows').select('from_date,to_date').is('done_at', null).order('from_date', { ascending: false }).limit(80);
  if (!pending?.length) return;
  await withAcu('bg-credits history', 'optional', async (raw) => {
    const acu = acuFor(raw, false, () => null);
    for (const w of pending) {
      if (Date.now() - t0 > budgetMs) break;
      await refreshWorkerLock(holder);
      try {
        const memos = await readWindow(acu, w.from_date, w.to_date);
        const bad = memos.filter(m => m.badLines.length);
        if (bad.length) await admin.from('bg_credit_numbers').upsert(bad.map(numberRow), { onConflict: 'ref' });
        // memos in this window that are no longer (or never were) bad-goods memos must not stay in the table
        let del = admin.from('bg_credit_numbers').delete().gte('doc_date', w.from_date).lt('doc_date', w.to_date);
        if (bad.length) del = del.not('ref', 'in', `(${bad.map(m => m.ref).join(',')})`);
        await del;
        await admin.from('bg_harvest_windows').update({ done_at: new Date().toISOString(), attempted_at: new Date().toISOString(), memos: memos.length, bad_memos: bad.length, error: null }).eq('from_date', w.from_date);
      } catch (e: any) {
        await admin.from('bg_harvest_windows').update({ attempted_at: new Date().toISOString(), error: String(e?.message ?? e).slice(0, 400) }).eq('from_date', w.from_date);
        break;                                   // something is wrong with the reads; try again on the next run rather than hammering Acumatica
      }
    }
  });
}

// Duplicate numbers for each memo: other memos (from the scanned history and from the current list) that carry the same number within 2 years.
async function duplicatesFor(memos: Memo[]) {
  const nums = [...new Set(memos.flatMap(m => extractNumbers(m.badLines)))];
  const rows = new Map<string, NumRow>();
  if (nums.length) {
    const { data } = await admin.from('bg_credit_numbers').select('ref,doc_date,numbers,status').overlaps('numbers', nums).limit(5000);
    for (const r of data ?? []) rows.set(r.ref, { ref: r.ref, date: r.doc_date, numbers: r.numbers, status: r.status });
  }
  for (const m of memos) rows.set(m.ref, { ref: m.ref, date: m.date, numbers: extractNumbers(m.badLines), status: m.status });     // the live list is more current than the table
  const all = [...rows.values()];
  return (m: Memo) => findConflicts({ ref: m.ref, date: m.date, numbers: extractNumbers(m.badLines) }, all);
}
const dupMessage = (c: { ref: string; date: string | null; number: string }) =>
  `Bad Goods number ${c.number} is also on credit memo ${c.ref}${c.date ? ' (' + c.date + ')' : ''}. The same number cannot be used twice within 2 years. Fix the number on the memo in Acumatica, then refresh.`;

async function requireHistory() {
  const h = await historyStatus();
  if (!h.complete) throw new Error(`Still checking the last 3 years of credit memos for repeated Bad Goods numbers (${h.done} of ${h.total} periods done). Try again in a few minutes.${h.error ? ' Last problem: ' + h.error : ''}`);
}

// ------------------------------------------------------------------------------------------------
// Customer names come from the customers table (one row per customer). The invoices table has many rows per customer, so a capped read of it misses most names.
async function customerNames(ids: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await admin.from('customers').select('customer_id,customer_name').in('customer_id', ids.slice(i, i + 200));
    for (const r of data ?? []) if (r.customer_name && !out[r.customer_id]) out[r.customer_id] = r.customer_name;
  }
  const missing = ids.filter(id => !out[id]);
  for (const id of missing.slice(0, 50)) {          // rare: a customer not in the customers table; take its name from any invoice
    const { data } = await admin.from('invoices').select('customer_name').eq('customer_id', id).not('customer_name', 'is', null).limit(1);
    if (data?.[0]?.customer_name) out[id] = data[0].customer_name;
  }
  return out;
}

async function listAll() {
  await ensureWindows();
  const { memos, approve } = await withAcu('bg-credits list', 'optional', async (raw) => ({ memos: await listMemos(acuFor(raw, false, () => null)), approve: (await findApprovePath(raw)).path }));
  const dupOf = await duplicatesFor(memos);
  const hist = await historyStatus();
  if (!hist.complete || hist.working) background(workQueue());
  const refs = memos.map(m => m.ref);
  const custIds = [...new Set(memos.map(m => m.customerId).filter(Boolean))];
  const names = await customerNames(custIds);
  const last: Record<string, any> = {};
  if (refs.length) { const { data } = await admin.from('bg_credit_runs').select('ref,outcome,message,started_at,finished_at').in('ref', refs).gte('started_at', recentCutoff()).order('started_at', { ascending: false }).limit(300); for (const r of data ?? []) if (!last[r.ref]) last[r.ref] = r; }
  const { data: doneRows } = await admin.from('bg_credit_runs').select('ref,customer_id,customer_name,total,finished_at,by_name').eq('outcome', 'complete').gte('finished_at', recentCutoff()).order('finished_at', { ascending: false }).limit(60);
  const seen = new Set<string>(); const done = (doneRows ?? []).filter(r => !seen.has(r.ref) && !!seen.add(r.ref));
  const doneMissing = done.filter(r => !r.customer_name && r.customer_id);
  if (doneMissing.length) { const nm = await customerNames([...new Set(doneMissing.map(r => r.customer_id as string))]); for (const r of doneMissing) r.customer_name = nm[r.customer_id] ?? null; }
  return {
    live_enabled: isLive(), approve_endpoint: !!approveEndpoint(), approve_available: !!approve, history: hist, dup_days: DUP_DAYS,
    items: memos.map(m => ({ numbers: extractNumbers(m.badLines), no_number: extractNumbers(m.badLines).length === 0, dups: dupOf(m), ref: m.ref, status: m.status, customer_id: m.customerId, customer_name: names[m.customerId] ?? null, date: m.date, total: m.total, description: m.description,
      bad_lines: m.badLines, line_count: m.lines.length, lines: m.lines.slice(0, 60).map(l => ({ descr: l.descr, qty: l.qty, amount: l.amount })), last_run: last[m.ref] ? { outcome: last[m.ref].outcome, message: last[m.ref].outcome === 'complete' ? null : last[m.ref].message, at: last[m.ref].finished_at ?? last[m.ref].started_at } : null })),
    done,
  };
}

// Takes one memo through the steps inside an Acumatica session that is already open, and logs the run.
type ApproveCache = { path: string | null; looked: boolean };
async function runWith(raw: Raw, ref: string, who: string, live: boolean, cache: ApproveCache): Promise<Outcome> {
  const { data: run } = await admin.from('bg_credit_runs').insert({ ref, by_name: who }).select('id').single();
  let outcome: Outcome;
  // The number after "Bad Goods" must not repeat within 2 years: checked against the scanned history at the moment of processing.
  const precheck = async (m: Memo): Promise<string | null> => {
    await admin.from('bg_credit_numbers').upsert(numberRow(m), { onConflict: 'ref' });
    const nums = extractNumbers(m.badLines); if (!nums.length) return null;
    const { data } = await admin.from('bg_credit_numbers').select('ref,doc_date,numbers,status').overlaps('numbers', nums).neq('ref', m.ref).limit(200);
    const c = findConflicts({ ref: m.ref, date: m.date, numbers: nums }, (data ?? []).map(r => ({ ref: r.ref, date: r.doc_date, numbers: r.numbers, status: r.status })));
    return c.length ? dupMessage(c[0]) : null;
  };
  try {
    outcome = await processMemo(acuFor(raw, live, () => cache.path), ref, {
      live, precheck,
      getApprovePath: async () => { if (!cache.looked) { cache.looked = true; cache.path = (await findApprovePath(raw)).path; } return cache.path; },
    }, async (steps) => { await admin.from('bg_credit_runs').update({ steps }).eq('id', run?.id); });
  } catch (e: any) {
    outcome = { status: 'failed', message: String(e?.message ?? e).slice(0, 300), steps: [], memo: null, total_ms: 0 };
  }
  const m = outcome.memo;
  await admin.from('bg_credit_runs').update({ finished_at: new Date().toISOString(), outcome: live ? outcome.status : 'preview', message: outcome.message, steps: outcome.steps, customer_id: m?.customerId ?? null, total: m?.total ?? null }).eq('id', run?.id);
  if (m?.customerId) { const nm = (await customerNames([m.customerId]))[m.customerId]; if (nm) await admin.from('bg_credit_runs').update({ customer_name: nm }).eq('id', run?.id); }
  return outcome;
}

async function runOne(ref: string, who: string) {
  const live = isLive();
  if (live) await requireHistory();
  // One run per memo at a time.
  const { data: busy } = await admin.from('bg_credit_runs').select('id').eq('ref', ref).is('finished_at', null).gte('started_at', new Date(Date.now() - 120_000).toISOString()).limit(1);
  if (busy?.length) return { status: 'refused', message: 'This credit memo is already being processed. Wait a moment and look again.', steps: [] as StepLog[], memo: null, total_ms: 0, live_enabled: live } as Outcome & { live_enabled: boolean };
  const cache: ApproveCache = { path: null, looked: false };
  let outcome: Outcome;
  try { outcome = await withAcu(`bg-credits ${ref}`, live ? 'required' : 'optional', async (raw) => runWith(raw, ref, who, live, cache)); }
  catch (e: any) { outcome = { status: 'failed', message: String(e?.message ?? e).slice(0, 300), steps: [], memo: null, total_ms: 0 }; }
  const m = outcome.memo;
  return { ...outcome, memo: m ? { ref: m.ref, status: m.status, total: m.total } : null, live_enabled: live } as any;
}

// ------------------------------------------------------------------------------------------------
// Queue: memos are put in a queue and one worker takes them through the steps one after another, many per Acumatica sign-in.
// The worker is started right away when something is queued, and by pg_cron every minute while anything is waiting.
// ------------------------------------------------------------------------------------------------
const WORKER_LOCK_MS = 150_000;     // one worker at a time; a lock older than this belongs to a worker that was cut off
const WORKER_BUDGET_MS = 100_000;   // do not START another memo after this long (one in progress takes under half a minute more)
const STALE_RUN_MS = 4 * 60_000;    // a "running" row this old belongs to a worker that was cut off: it goes back in line
const STOP_QUEUE = /busy with another job|sign-in failed|login is not set up|Refusing to write/i;   // problems with Acumatica itself, not with one memo
const background = (p: Promise<unknown>) => { const er = (globalThis as any).EdgeRuntime; if (er?.waitUntil) er.waitUntil(p); else p.catch(() => {}); };

async function takeWorkerLock(holder: string): Promise<boolean> {
  const stale = new Date(Date.now() - WORKER_LOCK_MS).toISOString();
  const { data } = await admin.from('bg_worker').update({ locked_at: new Date().toISOString(), holder }).eq('id', 1).or(`locked_at.is.null,locked_at.lt.${stale}`).select('id');
  return !!data?.length;
}
const refreshWorkerLock = (holder: string) => admin.from('bg_worker').update({ locked_at: new Date().toISOString() }).eq('id', 1).eq('holder', holder);
const dropWorkerLock = (holder: string) => admin.from('bg_worker').update({ locked_at: null, holder: null }).eq('id', 1).eq('holder', holder);

async function workQueue(): Promise<void> {
  const holder = crypto.randomUUID();
  if (!(await takeWorkerLock(holder))) return;
  const t0 = Date.now();
  try {
    await admin.from('bg_credit_queue').update({ status: 'queued', started_at: null }).eq('status', 'running').lt('started_at', new Date(Date.now() - STALE_RUN_MS).toISOString());
    const { count } = await admin.from('bg_credit_queue').select('ref', { count: 'exact', head: true }).eq('status', 'queued');
    if (count && isLive()) {
      const cache: ApproveCache = { path: null, looked: false };
      await withAcu('bg-credits queue', 'required', async (raw) => {
        while (isLive() && Date.now() - t0 < WORKER_BUDGET_MS) {
          const { data: next } = await admin.from('bg_credit_queue').select('ref,queued_by').eq('status', 'queued').order('queued_at', { ascending: true }).limit(1);
          const pick = next?.[0]; if (!pick) break;
          const { data: got } = await admin.from('bg_credit_queue').update({ status: 'running', started_at: new Date().toISOString() }).eq('ref', pick.ref).eq('status', 'queued').select('ref');
          if (!got?.length) continue;
          await refreshWorkerLock(holder);
          let out: Outcome;
          try { out = await runWith(raw, pick.ref, pick.queued_by ?? 'Queue', true, cache); }
          catch (e: any) { out = { status: 'failed', message: String(e?.message ?? e).slice(0, 300), steps: [], memo: null, total_ms: 0 }; }
          await admin.from('bg_credit_queue').delete().eq('ref', pick.ref);
          if (out.status === 'failed' && STOP_QUEUE.test(out.message ?? '')) break;      // Acumatica itself is the problem: the rest stay queued and the next minute's worker tries again
        }
      });
    }
    await harvestStep(90_000 - (Date.now() - t0), holder);                                   // the history scan uses whatever time is left
  } catch (e: any) { console.error('bg-credits worker', e?.message ?? e); }       // e.g. Acumatica busy or sign-in failed: everything stays queued
  finally { await dropWorkerLock(holder); }
}

async function queueRefs(refs: string[], who: string) {
  if (!isLive()) throw new Error('Live processing is switched off (RC_PROCESS_LIVE), so nothing can be queued.');
  if (!refs.length) throw new Error('Nothing to queue.');
  await requireHistory();
  await admin.from('bg_credit_queue').upsert(refs.map(ref => ({ ref, queued_by: who, queued_at: new Date().toISOString(), status: 'queued' })), { onConflict: 'ref', ignoreDuplicates: true });
  background(workQueue());
  return { queued: refs.length };
}

async function queueStatus() {
  const { data: rows } = await admin.from('bg_credit_queue').select('ref,status,queued_at,started_at,queued_by').order('queued_at', { ascending: true }).limit(400);
  const now = Date.now();
  const items = (rows ?? []).map((r: any) => ({ ref: r.ref, status: r.status === 'running' && r.started_at && now - Date.parse(r.started_at) > STALE_RUN_MS ? 'queued' : r.status, queued_by: r.queued_by }));
  const runningRefs = items.filter(i => i.status === 'running').map(i => i.ref);
  const steps: Record<string, any> = {};
  if (runningRefs.length) { const { data } = await admin.from('bg_credit_runs').select('ref,steps,started_at').in('ref', runningRefs).is('finished_at', null).order('started_at', { ascending: false }).limit(20); for (const r of data ?? []) if (!steps[r.ref]) steps[r.ref] = r.steps; }
  const { data: rec } = await admin.from('bg_credit_runs').select('ref,outcome,message,total,customer_name,finished_at,steps').not('finished_at', 'is', null).gte('finished_at', new Date(now - 20 * 60_000).toISOString()).order('finished_at', { ascending: false }).limit(300);
  const seen = new Set<string>(); const recent = (rec ?? []).filter((r: any) => !seen.has(r.ref) && !!seen.add(r.ref));
  const { data: w } = await admin.from('bg_worker').select('locked_at').eq('id', 1).maybeSingle();
  return { live_enabled: isLive(), items: items.map(i => ({ ...i, steps: steps[i.ref] ?? null })), recent, history: await historyStatus(), worker_active: !!w?.locked_at && now - Date.parse(w.locked_at) < WORKER_LOCK_MS };
}

async function cancelQueue() {
  const { data } = await admin.from('bg_credit_queue').delete().eq('status', 'queued').select('ref');
  return { cancelled: data?.length ?? 0 };
}

// Read-only setup check: what does Acumatica offer for Invoices and Memos, and what would be listed?
async function discover(who: string) {
  const out: any = { when: new Date().toISOString(), by: who, login: { username: ACU.username, source: ACU.source, tenant: ACU.tenant }, approve_endpoint: approveEndpoint() };
  const started = Date.now();
  await withAcu('bg-credits setup check', 'optional', async (raw) => {
    const a = await findApprovePath(raw); out.invoice_actions = a.invoiceActions; out.approve_path = a.path;
    const dflt = await raw('GET', `/entity/Default/${ACU.version}/swagger.json`);
    if (dflt.ok) { try { out.default_invoice_actions = Object.keys(JSON.parse(dflt.text)?.paths ?? {}).filter(p => /^\/Invoice\/[A-Za-z]+$/.test(p)); } catch { /* ignore */ } }
    const memos = await listMemos(acuFor(raw, false, () => null));
    out.memos = { total: memos.length, by_status: Object.fromEntries(['On Hold', 'Pending Approval', 'Balanced'].map(s => [s, memos.filter(m => m.status === s).length])),
      sample: memos.slice(0, 3).map(m => ({ ref: m.ref, status: m.status, customer: m.customerId, total: m.total, bad_lines: m.badLines })) };
  });
  out.total_ms = Date.now() - started;
  out.history = await historyStatus();
  const { data: row, error } = await admin.from('rc_probe').insert({ kind: 'bg_setup_1', created_by_name: who, data: out }).select('id').single();
  if (error) throw new Error(`could not save the result: ${error.message}`);
  return { id: row.id, summary: { login: out.login, approve_endpoint: out.approve_endpoint, approve_path: out.approve_path, invoice_actions: out.invoice_actions, memos: out.memos, history: out.history, total_ms: out.total_ms } };
}

// ------------------------------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST only' }, 405);
  // The scheduled job (pg_cron) starts the queue worker with a private token kept in the vault; it returns at once and works in the background.
  const wt = req.headers.get('x-bg-worker');
  if (wt) {
    const { data: okTok } = await admin.rpc('bg_worker_token_ok', { p_token: wt });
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
  if (!acc) return json({ ok: false, error: 'You do not have access to Bad Goods Credits.' }, 403);
  const { data: prof } = await admin.from('profiles').select('full_name').eq('id', ud.user.id).maybeSingle();
  const who = (prof?.full_name ?? acc.display_name ?? email) as string;
  let p: any = {}; try { p = await req.json(); } catch { /* empty */ }
  try {
    switch (p.action) {
      case 'me': return json({ ok: true, name: who, email, steps: STEPS.map(([key, label]) => ({ key, label })) });
      case 'list': return json({ ok: true, ...(await listAll()) });
      case 'run': {
        if (typeof p.ref !== 'string' || !/^[A-Za-z0-9-]{3,20}$/.test(p.ref)) return json({ ok: false, error: 'Bad request' }, 400);
        const out = await runOne(p.ref, who);
        return json({ ok: true, ...out, note: isLive() ? undefined : 'Live processing is switched off, so this was a preview. Nothing was changed in Acumatica.' });
      }
      case 'queue': {
        const refs = (Array.isArray(p.refs) ? p.refs : []).filter((x: unknown) => typeof x === 'string' && /^[A-Za-z0-9-]{3,20}$/.test(x)).slice(0, 300) as string[];
        return json({ ok: true, ...(await queueRefs([...new Set(refs)], who)) });
      }
      case 'queue_status': return json({ ok: true, ...(await queueStatus()) });
      case 'cancel_queue': return json({ ok: true, ...(await cancelQueue()) });
      case 'discover': return json({ ok: true, ...(await discover(who)) });
      default: return json({ ok: false, error: `unknown action ${p.action}` }, 400);
    }
  } catch (e: any) {
    console.error('bg-credits', p.action, e);
    return json({ ok: false, error: String(e?.message ?? e).slice(0, 300) }, 500);
  }
});
