// bg-credits / engine.ts
// Bad Goods Credits: credit memos in Acumatica's "Invoices and Memos" screen (the `Invoice` entity) that have a line whose description
// mentions "bad" (Bad Goods, bad goods, BAD GOODS ...) are taken through: Remove hold -> Approve -> Release. They are NOT applied to an invoice.
// No Deno or network code here: it talks to Acumatica only through the `Acu` interface, so it can be tested against a simulator (engine.test.ts).
//
// Safety design (same as the RC processing engine):
//  - It always READS the memo first and carries on from wherever it is (safe to run again, never repeats a step that already happened).
//  - Every write is checked by reading the memo back; a step that does not take effect stops the run.
//  - A memo is only touched if it is a Credit Memo with at least one "bad" line, re-checked at the moment of processing.
//  - The only writes allowed are in writeAllowed() below.

export type R = { status: number; ok: boolean; data: any };
export interface Acu {
  get(path: string): Promise<R>;
  put(path: string, body: unknown): Promise<R>;
  action(path: string, body: unknown): Promise<R>;   // POST an action and wait for a long-running one to finish; ok=true when done
}

export const STEPS = [['remove_hold', 'Remove hold'], ['approve', 'Approve'], ['release', 'Release']] as const;
export type StepKey = typeof STEPS[number][0];
export const LISTED_STATUSES = ['On Hold', 'Pending Approval', 'Balanced'] as const;
const RELEASED = ['Open', 'Closed'];

export const isBadText = (s: unknown): boolean => typeof s === 'string' && /bad/i.test(s);

// The number written after the words "Bad Goods" ("Bad Goods: 40101-Sept 01,2026" -> 40101, "Bad goods #35488 16/06/25" -> 35488,
// "Bad Goods#97130847" -> 97130847). At least 3 digits; a date such as 16/06/25 or a year is not a number. Leading zeros are dropped.
export function extractNumbers(lines: string[]): string[] {
  const out = new Set<string>();
  for (const l of lines) {
    const re = /bad\s*goods?\s*(?:no\.?|number|nbr)?\s*[:#\-]*\s*#?\s*(\d{3,})(?![\d\/])/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(l))) {
      const nxt = l[re.lastIndex];
      if (/^(19|20)\d\d$/.test(m[1]) && (nxt === '-' || nxt === '/')) continue;       // a year at the start of a date
      out.add(m[1].replace(/^0+/, '') || '0');
    }
  }
  return [...out];
}

// No two Bad Goods credit memos may carry the same number within 2 years of each other.
export const DUP_DAYS = 730;
export type NumRow = { ref: string; date: string | null; numbers: string[]; status?: string | null };
export type Conflict = { ref: string; date: string | null; number: string; status: string | null };
export function findConflicts(self: { ref: string; date: string | null; numbers: string[] }, others: NumRow[], days = DUP_DAYS): Conflict[] {
  const out: Conflict[] = [];
  for (const o of others) {
    if (o.ref === self.ref) continue;
    const shared = o.numbers.filter(n => self.numbers.includes(n)); if (!shared.length) continue;
    if (self.date && o.date && Math.abs(Date.parse(self.date) - Date.parse(o.date)) / 86_400_000 > days) continue;
    for (const n of shared) out.push({ ref: o.ref, date: o.date, number: n, status: o.status ?? null });
  }
  return out;
}

// Acumatica sends a blank field as {} (no value); that must read as null, never as an object that prints "[object Object]".
const V = (o: any, k: string) => { const x = o?.[k]; if (x && typeof x === 'object') return 'value' in x && (x.value === null || typeof x.value !== 'object') ? x.value : null; return x ?? null; };
const q = encodeURIComponent;
const w = (v: unknown) => ({ value: v });
const round2 = (n: number) => Math.round(n * 100) / 100;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
class Waiting extends Error {}

const nestedReasons = (x: any, out: string[] = [], depth = 0): string[] => {
  if (!x || typeof x !== 'object' || depth > 6) return out;
  for (const [k, v] of Object.entries(x)) {
    if ((k === 'error' || k === 'exceptionMessage' || k === 'innerException') && typeof v === 'string' && v.trim()) out.push(v.trim());
    else if (v && typeof v === 'object') nestedReasons(v, out, depth + 1);
  }
  return out;
};
export const errText = (r: R) => {
  const base = `${r.status} ${typeof r.data === 'string' ? r.data : (r.data?.exceptionMessage ?? r.data?.message ?? JSON.stringify(r.data ?? '').slice(0, 160))}`;
  const extra = [...new Set(nestedReasons(r.data))].filter(e => !base.includes(e)).slice(0, 3).join(' | ');
  return (extra ? `${base} [${extra}]` : base).slice(0, 420);
};

// The only writes this tool may make. Anything else is refused in code, whatever the engine asks for.
export const APPROVE_PATH = /^\/entity\/[A-Za-z0-9_-]+\/[0-9.]+\/Invoice\/[A-Za-z]*Approve[A-Za-z]*$/;
export const PA_ITEM = '10001846';   // PRICE ADJUSTMENT, a non-stock item (Z-NONSTOCK): never moves stock
const DETAIL_KEYS = new Set(['InventoryID', 'TransactionDescription', 'Qty', 'UnitPrice', 'TaxCategory']);
export function isPriceAdjustmentCreate(body: any): boolean {
  if (!body || typeof body !== 'object') return false;
  if (Object.keys(body).sort().join(',') !== 'Customer,Description,Details,Hold,Type') return false;
  if (body.Type?.value !== 'Credit Memo' || body.Hold?.value !== true || typeof body.Customer?.value !== 'string' || !body.Customer.value) return false;
  const d = body.Details; if (!Array.isArray(d) || d.length < 1 || d.length > 40) return false;
  return d.every((l: any) => l && typeof l === 'object' && Object.keys(l).every(k => DETAIL_KEYS.has(k)) && l.InventoryID?.value === PA_ITEM
    && Number.isFinite(l.Qty?.value) && l.Qty.value > 0 && Number.isFinite(l.UnitPrice?.value) && l.UnitPrice.value > 0);
}
export function writeAllowed(kind: 'put' | 'action', path: string, body: unknown, approvePath: string | null): boolean {
  const clean = path.split('?')[0];
  if (kind === 'put') {
    if (clean !== '/Invoice') return false;
    const keys = Object.keys((body ?? {}) as object).sort().join(',');
    if (keys === 'Hold,ReferenceNbr,Type') return true;          // take the hold off one credit memo
    return isPriceAdjustmentCreate(body);                        // or create one price-adjustment credit memo on hold
  }
  if (clean === '/Invoice/ReleaseInvoice') return true;
  return !!approvePath && APPROVE_PATH.test(approvePath) && clean === approvePath;
}

export type Memo = {
  id: string; ref: string; type: string; status: string; hold: boolean; customerId: string; description: string; date: string | null;
  total: number; lines: { descr: string; qty: number; amount: number }[]; badLines: string[];
};
export function mapMemo(o: any): Memo {
  const lines = (Array.isArray(o?.Details) ? o.Details : []).map((d: any) => ({
    descr: typeof V(d, 'TransactionDescription') === 'string' ? String(V(d, 'TransactionDescription')) : '',
    qty: Number(V(d, 'Qty') ?? 0), amount: Number(V(d, 'Amount') ?? V(d, 'ExtendedPrice') ?? 0),
  }));
  const sum = lines.reduce((s: number, l: { amount: number }) => s + l.amount, 0);
  const amt = Number(V(o, 'Amount') ?? 0), tax = Number(V(o, 'TaxTotal') ?? 0);
  return {
    id: o?.id, ref: String(V(o, 'ReferenceNbr') ?? ''), type: String(V(o, 'Type') ?? ''), status: String(V(o, 'Status') ?? ''), hold: V(o, 'Hold') === true,
    customerId: String(V(o, 'Customer') ?? V(o, 'CustomerID') ?? ''), description: typeof V(o, 'Description') === 'string' ? String(V(o, 'Description')) : '',
    date: typeof V(o, 'Date') === 'string' ? String(V(o, 'Date')).slice(0, 10) : null,
    total: round2(amt > 0 ? amt : sum + tax), lines, badLines: lines.filter((l: { descr: string }) => isBadText(l.descr)).map((l: { descr: string }) => l.descr.trim()),
  };
}
export const stepOf = (status: string): StepKey | null => status === 'On Hold' ? 'remove_hold' : status === 'Pending Approval' ? 'approve' : status === 'Balanced' ? 'release' : null;

// All credit memos waiting to be released that have a "bad" line.
export async function listMemos(acu: Acu): Promise<Memo[]> {
  const out: Memo[] = [];
  for (const st of LISTED_STATUSES) {
    const r = await acu.get(`/Invoice?$filter=${q(`Type eq 'Credit Memo' and Status eq '${st}'`)}&$expand=Details`);
    if (!r.ok) throw new Error(`could not read the ${st} credit memos (${errText(r)})`);
    for (const o of Array.isArray(r.data) ? r.data : []) { const m = mapMemo(o); if (m.type === 'Credit Memo' && m.badLines.length) out.push(m); }
  }
  return out.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.ref.localeCompare(b.ref));
}
export async function readMemo(acu: Acu, ref: string): Promise<Memo | null> {
  const r = await acu.get(`/Invoice?$filter=${q(`Type eq 'Credit Memo' and ReferenceNbr eq '${ref.replace(/'/g, "''")}'`)}&$expand=Details&$top=1`);
  if (!r.ok) throw new Error(`could not read credit memo ${ref} (${errText(r)})`);
  const o = Array.isArray(r.data) ? r.data[0] : null;
  return o ? mapMemo(o) : null;
}

export type StepLog = { step: StepKey; label: string; status: 'pending' | 'done' | 'ran' | 'next' | 'waiting' | 'failed'; ms?: number; detail?: string };
export type Outcome = { status: 'complete' | 'waiting' | 'failed' | 'refused' | 'preview'; message: string; steps: StepLog[]; memo: Memo | null; total_ms: number };
export type Opts = { live: boolean; requireBad?: boolean; getApprovePath: () => Promise<string | null>; precheck?: (memo: Memo) => Promise<string | null> };   // precheck: a reason to leave the memo alone, or null

export async function processMemo(acu: Acu, ref: string, opts: Opts, onStep: (steps: StepLog[]) => void | Promise<void> = () => {}): Promise<Outcome> {
  const t00 = Date.now();
  const steps: StepLog[] = STEPS.map(([step, label]) => ({ step, label, status: 'pending' }));
  const at = (k: StepKey) => steps.find(s => s.step === k)!;
  let memo: Memo | null = null;
  const out = (status: Outcome['status'], message: string): Outcome => ({ status, message, steps, memo, total_ms: Date.now() - t00 });
  try { memo = await readMemo(acu, ref); } catch (e: any) { return out('failed', String(e?.message ?? e)); }
  if (!memo) return out('refused', `Credit memo ${ref} was not found in Acumatica.`);
  if (opts.requireBad !== false && !memo.badLines.length) return out('refused', `Credit memo ${ref} has no line mentioning "bad", so it is not a Bad Goods credit and was left alone.`);
  if (opts.precheck) {
    let why: string | null = null;
    try { why = await opts.precheck(memo); } catch (e: any) { return out('failed', `could not check the Bad Goods number (${String(e?.message ?? e).slice(0, 200)})`); }
    if (why) return out('refused', why);
  }

  const refresh = async () => { const m = await readMemo(acu, ref); if (!m) throw new Error('the credit memo disappeared'); memo = m; return m; };
  const markDoneBefore = (key: StepKey) => { for (const [k] of STEPS) { if (k === key) break; if (at(k).status === 'pending') at(k).status = 'done'; } };

  for (let guard = 0; guard < 6; guard++) {
    const st = memo!.status;
    if (RELEASED.includes(st)) { for (const s of steps) if (s.status === 'pending') { s.status = 'done'; s.detail = s.detail ?? 'not needed'; } await onStep(steps); return out('complete', `Credit memo ${ref} is released.`); }
    const key = stepOf(st);
    if (!key) return out('refused', `Credit memo ${ref} is ${st}, so nothing can be done with it here.`);
    markDoneBefore(key);
    if (!opts.live) { at(key).status = 'next'; await onStep(steps); return out('preview', `Next step: ${at(key).label}.`); }
    const t0 = Date.now();
    try {
      let detail = '';
      if (key === 'remove_hold') {
        const r = await acu.put('/Invoice', { Type: w('Credit Memo'), ReferenceNbr: w(ref), Hold: w(false) });
        if (!r.ok) throw new Error(`could not remove the hold (${errText(r)})`);
        const now = await refresh();
        if (now.status === 'On Hold') throw new Error('the credit memo is still On Hold');
        detail = `now ${now.status}`;
      } else if (key === 'approve') {
        const path = await opts.getApprovePath();
        if (!path) throw new Waiting(`Credit memo ${ref} is waiting for approval, but the Approve action for Invoices and Memos is not set up for the API yet. Ask the Acumatica admin to add an Approve action to the Invoice entity (Invoices and Memos, AR301000) in the DFL endpoint, the way ARInvApprove was added to SalesInvoice. Or approve it by hand in Acumatica and run this again.`);
        const r = await acu.action(path, { entity: { id: memo!.id } });
        if (!r.ok) throw new Error(`Acumatica refused the approval (${errText(r)}). The API login may not be an approver for this credit memo.`);
        const now = await refresh();
        if (now.status === 'Pending Approval') throw new Error('the credit memo is still Pending Approval after Approve');
        detail = `now ${now.status}`;
      } else {
        const r = await acu.action('/Invoice/ReleaseInvoice', { entity: { id: memo!.id } });
        if (!r.ok) throw new Error(`could not release the credit memo (${errText(r)})`);
        let now = await refresh();
        for (let i = 0; i < 3 && !RELEASED.includes(now.status); i++) { await sleep(700); now = await refresh(); }
        if (!RELEASED.includes(now.status)) throw new Error(`the credit memo is ${now.status} after Release`);
        detail = `released`;
      }
      at(key).status = 'ran'; at(key).ms = Date.now() - t0; at(key).detail = detail; await onStep(steps);
    } catch (e: any) {
      at(key).ms = Date.now() - t0;
      if (e instanceof Waiting) { at(key).status = 'waiting'; at(key).detail = e.message; await onStep(steps); return out('waiting', e.message); }
      at(key).status = 'failed'; at(key).detail = String(e?.message ?? e).slice(0, 800); await onStep(steps);
      return out('failed', `${at(key).label}: ${at(key).detail}`);
    }
  }
  return out('failed', `Credit memo ${ref} did not reach Released after several steps. Check it in Acumatica.`);
}

// ---------------------------------------------------------------------------
// History scan: every credit memo of the last few years is read in half-month windows so a reused number can be caught.
// ---------------------------------------------------------------------------
// Half-month windows [from, to) from `daysBack` days ago up to the one containing today, newest first.
export function halfMonthWindows(today: string, daysBack: number): { from: string; to: string }[] {
  const t = new Date(today + 'T00:00:00Z'); const start = new Date(t.getTime() - daysBack * 86_400_000);
  let y = start.getUTCFullYear(), m = start.getUTCMonth(), half = start.getUTCDate() >= 16 ? 1 : 0;
  const iso = (d: Date) => d.toISOString().slice(0, 10); const out: { from: string; to: string }[] = [];
  for (;;) {
    const from = new Date(Date.UTC(y, m, half ? 16 : 1)); const to = half ? new Date(Date.UTC(y, m + 1, 1)) : new Date(Date.UTC(y, m, 16));
    if (from.getTime() > t.getTime()) break;
    out.push({ from: iso(from), to: iso(to) });
    if (half) { m++; half = 0; if (m > 11) { m = 0; y++; } } else half = 1;
  }
  return out.reverse();
}
// All credit memos (any status) dated in [from, to).
export async function readWindow(acu: Acu, from: string, to: string): Promise<Memo[]> {
  const f = `Type eq 'Credit Memo' and Date ge datetimeoffset'${from}T00:00:00Z' and Date lt datetimeoffset'${to}T00:00:00Z'`;
  const r = await acu.get(`/Invoice?$filter=${q(f)}&$expand=Details`);
  if (!r.ok) throw new Error(`could not read the credit memos dated ${from} to ${to} (${errText(r)})`);
  return (Array.isArray(r.data) ? r.data : []).map(mapMemo).filter(m => m.type === 'Credit Memo');
}
