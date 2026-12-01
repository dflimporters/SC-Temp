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
export function writeAllowed(kind: 'put' | 'action', path: string, body: unknown, approvePath: string | null): boolean {
  const clean = path.split('?')[0];
  if (kind === 'put') {
    if (clean !== '/Invoice') return false;
    const keys = Object.keys((body ?? {}) as object).sort().join(',');
    return keys === 'Hold,ReferenceNbr,Type';          // exactly: take the hold off one credit memo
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
export type Opts = { live: boolean; getApprovePath: () => Promise<string | null> };

export async function processMemo(acu: Acu, ref: string, opts: Opts, onStep: (steps: StepLog[]) => void | Promise<void> = () => {}): Promise<Outcome> {
  const t00 = Date.now();
  const steps: StepLog[] = STEPS.map(([step, label]) => ({ step, label, status: 'pending' }));
  const at = (k: StepKey) => steps.find(s => s.step === k)!;
  let memo: Memo | null = null;
  const out = (status: Outcome['status'], message: string): Outcome => ({ status, message, steps, memo, total_ms: Date.now() - t00 });
  try { memo = await readMemo(acu, ref); } catch (e: any) { return out('failed', String(e?.message ?? e)); }
  if (!memo) return out('refused', `Credit memo ${ref} was not found in Acumatica.`);
  if (!memo.badLines.length) return out('refused', `Credit memo ${ref} has no line mentioning "bad", so it is not a Bad Goods credit and was left alone.`);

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
