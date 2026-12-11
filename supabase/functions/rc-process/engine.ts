// rc-process / engine.ts
// Takes a confirmed RC check through Acumatica: RC -> receipt -> confirmed shipment -> credit memo -> released -> applied to the invoice.
// No Deno or network code here: it talks to Acumatica only through the `Acu` interface, so it can be tested against a simulator.
//
// Safety design:
//  - It always READS the current state first and carries on from wherever the documents already are (safe to re-run).
//  - Every write step checks the result by reading it back; a step that does not take effect stops the run.
//  - Dry run (live=false) reads only and reports what it would do.
//  - `upTo` stops after a named step (used for the first careful tests).
//  - A credit larger than `maxTotal` is refused (maxTotal can be Infinity = no limit).
//  - Approve steps use the custom endpoint when it exists; otherwise the run stops at "waiting for approval".

export type R = { status: number; ok: boolean; data: any };
export interface Acu {
  get(path: string): Promise<R>;
  put(path: string, body: unknown): Promise<R>;
  action(path: string, body: unknown): Promise<R>;   // POST an action and wait for a long-running one to finish; ok=true when done
}

export const STEPS = [
  ['rc_release_hold', 'Remove hold on the RC'],
  ['rc_approve', 'Approve the RC'],
  ['create_receipt', 'Create the receipt'],
  ['shipment_prepare', 'Remove hold on the shipment and enter the counted quantities'],
  ['confirm_shipment', 'Confirm the shipment'],
  ['prepare_invoice', 'Prepare the credit memo'],
  ['cm_release_hold', 'Remove hold on the credit memo'],
  ['cm_approve', 'Approve the credit memo'],
  ['cm_release', 'Release the credit memo'],
  ['apply', 'Apply the credit memo to the invoice and release'],
] as const;
export type StepKey = typeof STEPS[number][0];

export type Ctx = {
  rcNbr: string; invoiceRef: string; customerId: string;
  credit: { rc_line: number; credit_qty: number }[];     // credited quantity per RC line (from the confirmed counts)
  estimate: number;                                      // expected credit memo amount, tax included
  today: string;                                         // YYYY-MM-DD, Jamaica
  refs: { shipment?: string; creditMemo?: string; applied?: boolean | 'skipped' };
};
export type Opts = {
  live: boolean; upTo?: StepKey; maxTotal: number;
  approveEndpoint: string | null;                        // e.g. "DFL/1.0.001"; null = Approve is not available through the API yet
};
export type StepLog = { step: StepKey; label: string; status: 'pending' | 'done' | 'ran' | 'next' | 'waiting' | 'failed'; ms?: number; detail?: string };
export type Outcome = { status: 'complete' | 'waiting' | 'stopped' | 'failed' | 'preview' | 'refused'; message: string; steps: StepLog[]; refs: Ctx['refs']; total_ms: number };

type Rc = { id: string; status: string; hold: boolean };
type Ship = { id: string; nbr: string; status: string; hold: boolean; shipVia?: string; controlQty: number; shippedQty: number; details: { id: string; line: number; orderLine: number; orderNbr: string; orderType: string | null; shipped: number }[] };
type Cm = { id: string; ref: string; customer: string; status: string; amount: number; balance: number; description: string; shipments: string[]; orders: string[] };
type State = { rc: Rc | null; ship: Ship | null; cm: Cm | null };

// Acumatica sends a blank field as {} (no value); that must read as null, never as an object that prints "[object Object]".
const V = (o: any, k: string) => { const x = o?.[k]; if (x && typeof x === 'object') return 'value' in x && (x.value === null || typeof x.value !== 'object') ? x.value : null; return x ?? null; };
const q = encodeURIComponent;
const w = (v: unknown) => ({ value: v });
const round2 = (n: number) => Math.round(n * 100) / 100;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
// Acumatica often answers with a generic message ("Operation failed") and puts the real reason in a nested field, so collect those too.
const nestedReasons = (x: any, out: string[] = [], depth = 0): string[] => {
  if (!x || typeof x !== 'object' || depth > 6) return out;
  for (const [k, v] of Object.entries(x)) {
    if ((k === 'error' || k === 'exceptionMessage' || k === 'innerException') && typeof v === 'string' && v.trim()) out.push(v.trim());
    else if (v && typeof v === 'object') nestedReasons(v, out, depth + 1);
  }
  return out;
};
const errText = (r: R) => {
  const base = `${r.status} ${typeof r.data === 'string' ? r.data : (r.data?.exceptionMessage ?? r.data?.message ?? JSON.stringify(r.data ?? '').slice(0, 160))}`;
  const extra = [...new Set(nestedReasons(r.data))].filter(e => !base.includes(e)).slice(0, 3).join(' | ');
  return (extra ? `${base} [${extra}]` : base).slice(0, 420);
};
class Waiting extends Error {}

// The only writes the live connection may make. Anything else is refused in code, whatever the engine asks for.
export const ALLOWED_ACTIONS = ['/SalesOrder/OpenSalesOrder', '/SalesOrder/SalesOrderCreateReceipt', '/Shipment/ConfirmShipment', '/Shipment/PrepareInvoice', '/SalesInvoice/ReleaseSalesInvoice', '/Payment/ReleasePayment'];
// Returns are collected by our own pickup truck. An RC whose Acumatica order has no Ship Via (Acumatica then refuses to confirm the shipment) gets this one;
// 1,193 of the last ~1,230 RCs already use it.
export const RC_DEFAULT_SHIP_VIA = 'PICKUPTRK01';
export const ALLOWED_PUTS = ['/SalesOrder', '/Shipment', '/SalesInvoice', '/Payment'];
export function writeAllowed(kind: 'put' | 'action', path: string, approveEndpoint: string | null): boolean {
  const clean = path.split('?')[0];
  if (kind === 'put') return ALLOWED_PUTS.includes(clean);
  if (ALLOWED_ACTIONS.includes(clean)) return true;
  return !!approveEndpoint && (clean === `/entity/${approveEndpoint}/SalesOrder/Approve` || clean === `/entity/${approveEndpoint}/SalesInvoice/ARInvApprove`);
}

const RC_PAST_RECEIPT = ['Shipping', 'Back Order', 'Completed'];
const SHIP_CONFIRMED = ['Confirmed', 'Completed', 'Invoiced'];
const CM_RELEASED = ['Open', 'Closed'];

// ---- readers -----------------------------------------------------------------------------------------------
async function readRc(acu: Acu, ctx: Ctx, details = false): Promise<(Rc & { warehouse?: string }) | null> {
  const r = await acu.get(`/SalesOrder?$filter=${q(`OrderType eq 'RC' and OrderNbr eq '${ctx.rcNbr}'`)}&$top=1${details ? '&$expand=Details' : ''}`);
  if (!r.ok) throw new Error(`could not read the RC (${errText(r)})`);
  const o = Array.isArray(r.data) ? r.data[0] : null;
  if (!o) return null;
  return { id: o.id, status: V(o, 'Status'), hold: V(o, 'Hold') === true, warehouse: details ? V(o.Details?.[0], 'WarehouseID') ?? undefined : undefined };
}
const mapShip = (o: any): Ship => ({
  id: o.id, nbr: V(o, 'ShipmentNbr'), status: V(o, 'Status'), hold: V(o, 'Hold') === true,
  shipVia: 'ShipVia' in o ? String(V(o, 'ShipVia') ?? '') : undefined,   // '' = blank in Acumatica; undefined = the field was not returned
  controlQty: Number(V(o, 'ControlQty') ?? 0), shippedQty: Number(V(o, 'ShippedQty') ?? 0),
  details: (o.Details ?? []).map((d: any) => ({ id: d.id, line: V(d, 'LineNbr'), orderLine: V(d, 'OrderLineNbr'), orderNbr: V(d, 'OrderNbr'), orderType: V(d, 'OrderType'), shipped: Number(V(d, 'ShippedQty') ?? 0) })),
});
async function findShip(acu: Acu, ctx: Ctx, statuses: string[]): Promise<Ship | null> {
  if (ctx.refs.shipment) {
    const r = await acu.get(`/Shipment/${q(ctx.refs.shipment)}?$expand=Details`);
    if (!r.ok) throw new Error(`could not read shipment ${ctx.refs.shipment} (${errText(r)})`);
    return r.data ? mapShip(r.data) : null;
  }
  for (const st of statuses) {
    const r = await acu.get(`/Shipment?$filter=${q(`Operation eq 'Receipt' and CustomerID eq '${ctx.customerId}' and Status eq '${st}'`)}&$expand=Details`);
    if (!r.ok) throw new Error(`could not look for the receipt (${errText(r)})`);
    for (const o of Array.isArray(r.data) ? r.data : []) {
      const s = mapShip(o);
      if (s.details.some(d => d.orderNbr === ctx.rcNbr && (d.orderType ?? 'RC') === 'RC')) return s;
    }
  }
  return null;
}
// A credit memo's Amount is empty until it is released, so before that take the total from the detail total plus tax, then the balance.
const mapCm = (o: any): Cm => {
  const amount = Number(V(o, 'Amount') ?? 0), balance = Number(V(o, 'Balance') ?? 0), lines = Number(V(o, 'DetailTotal') ?? 0) + Number(V(o, 'TaxTotal') ?? 0);
  return { id: o.id, ref: V(o, 'ReferenceNbr'), customer: String(V(o, 'CustomerID') ?? V(o, 'Customer') ?? ''), status: V(o, 'Status'), amount: amount > 0 ? amount : lines > 0 ? lines : balance, balance, description: typeof V(o, 'Description') === 'string' ? V(o, 'Description') : '',
    shipments: (Array.isArray(o.Details) ? o.Details : []).map((d: any) => String(V(d, 'ShipmentNbr') ?? '')).filter(Boolean),
    orders: (Array.isArray(o.Details) ? o.Details : []).map((d: any) => String(V(d, 'OrderNbr') ?? '')).filter(Boolean) };
};
// When the credit memo cannot be matched, say what WAS found so the problem can be seen.
async function candidates(acu: Acu, ctx: Ctx): Promise<string> {
  const seen: string[] = []; const errs: string[] = [];
  for (const st of ['On Hold', 'Pending Approval', 'Balanced', 'Open']) {
    const r = await acu.get(`/SalesInvoice?$filter=${q(`Type eq 'Credit Memo' and CustomerID eq '${ctx.customerId}' and Status eq '${st}'`)}`);
    if (!r.ok) { errs.push(`${st}: ${errText(r)}`); continue; }
    for (const c of (Array.isArray(r.data) ? r.data : []).map(mapCm)) seen.push(`${c.ref} [${c.status}, J$${c.amount}, "${c.description.slice(0, 40)}"]`);
  }
  const all = await acu.get(`/SalesInvoice?$filter=${q(`Type eq 'Credit Memo' and CustomerID eq '${ctx.customerId}'`)}&$top=10`);
  const anyStatus = all.ok ? (Array.isArray(all.data) ? all.data : []).map(mapCm).map(c => `${c.ref} [${c.status}]`).join(', ') : `error ${errText(all)}`;
  seen.push(`(any status: ${anyStatus || 'none'})`);
  const head = `Looking for a credit memo for invoice ${ctx.invoiceRef} (customer ${ctx.customerId}), expected J$${ctx.estimate}.`;
  if (errs.length) return `${head} Acumatica errors: ${errs.join('; ')}.`;
  return seen.length ? `${head} This customer's open credit memos: ${seen.slice(0, 8).join('; ')}${seen.length > 8 ? `; and ${seen.length - 8} more` : ''}.` : `${head} This customer has no credit memos that are On Hold, Pending Approval, Balanced or Open.`;
}
async function findCm(acu: Acu, ctx: Ctx, statuses: string[]): Promise<Cm | null> {
  if (ctx.refs.creditMemo) {
    const r = await acu.get(`/SalesInvoice?$filter=${q(`Type eq 'Credit Memo' and ReferenceNbr eq '${ctx.refs.creditMemo}'`)}&$top=1`);
    if (!r.ok) throw new Error(`could not read credit memo ${ctx.refs.creditMemo} (${errText(r)})`);
    const o = Array.isArray(r.data) ? r.data[0] : null;
    return o ? mapCm(o) : null;
  }
  for (const st of statuses) {
    const r = await acu.get(`/SalesInvoice?$filter=${q(`Type eq 'Credit Memo' and CustomerID eq '${ctx.customerId}' and Status eq '${st}'`)}&$expand=Details`);
    if (!r.ok) throw new Error(`could not look for the credit memo (${errText(r)})`);
    // Matched by the invoice number in its description, or (when the RC had no description) by the shipment / RC on its lines.
    const mine = (c: Cm) => c.description.includes(ctx.invoiceRef) || (!!ctx.refs.shipment && c.shipments.includes(ctx.refs.shipment)) || c.orders.includes(ctx.rcNbr);
    const hits = (Array.isArray(r.data) ? r.data : []).map(mapCm).filter(c => mine(c) && Math.abs(c.amount - ctx.estimate) <= 0.05);
    if (hits.length > 1) throw new Error(`more than one credit memo matches (${hits.map(h => h.ref).join(', ')}); check Acumatica by hand`);
    if (hits.length === 1) return hits[0];
  }
  return null;
}

// ---- where is everything now? ------------------------------------------------------------------------------
async function observe(acu: Acu, ctx: Ctx): Promise<State> {
  const rc = await readRc(acu, ctx);
  if (!rc) throw new Error(`RC ${ctx.rcNbr} was not found in Acumatica`);
  let ship: Ship | null = null; let cm: Cm | null = null;
  if (RC_PAST_RECEIPT.includes(rc.status) || ctx.refs.shipment) {
    ship = await findShip(acu, ctx, ['On Hold', 'Open', 'Confirmed', 'Completed', 'Invoiced']);
    if (ship && (SHIP_CONFIRMED.includes(ship.status) || ctx.refs.creditMemo)) cm = await findCm(acu, ctx, ['On Hold', 'Pending Approval', 'Balanced', 'Open', 'Closed']);
  }
  return { rc, ship, cm };
}

const creditFor = (ctx: Ctx, orderLine: number) => ctx.credit.find(c => c.rc_line === orderLine)?.credit_qty;
function shipmentMatchesCounts(ctx: Ctx, s: Ship) {
  return !s.hold && s.shippedQty > 0 && Math.abs(s.controlQty - s.shippedQty) < 1e-9
    && s.details.every(d => { const c = creditFor(ctx, d.orderLine); return c === undefined || Math.abs(d.shipped - c) < 1e-9; });
}

function isDone(key: StepKey, ctx: Ctx, st: State): boolean {
  const { rc, ship, cm } = st;
  switch (key) {
    case 'rc_release_hold': return !!rc && rc.status !== 'On Hold';
    case 'rc_approve': return !!rc && rc.status !== 'Pending Approval' && rc.status !== 'On Hold';
    case 'create_receipt': return !!ship || (!!rc && RC_PAST_RECEIPT.includes(rc.status));
    case 'shipment_prepare': return !!ship && (!['On Hold', 'Open'].includes(ship.status) || (ship.status === 'Open' && shipmentMatchesCounts(ctx, ship)));
    case 'confirm_shipment': return !!ship && SHIP_CONFIRMED.includes(ship.status);
    case 'prepare_invoice': return !!cm;
    case 'cm_release_hold': return !!cm && cm.status !== 'On Hold';
    case 'cm_approve': return !!cm && cm.status !== 'Pending Approval' && cm.status !== 'On Hold';
    case 'cm_release': return !!cm && CM_RELEASED.includes(cm.status);
    case 'apply': return !!cm && (cm.balance <= 0.004 || !!ctx.refs.applied);
  }
}

// ---- the main run ------------------------------------------------------------------------------------------
export async function runProcess(acu: Acu, ctx: Ctx, opts: Opts, onStep: (steps: StepLog[], refs: Ctx['refs']) => void | Promise<void> = () => {}): Promise<Outcome> {
  const t00 = Date.now();
  const steps: StepLog[] = STEPS.map(([step, label]) => ({ step, label, status: 'pending' }));
  const at = (k: StepKey) => steps.find(s => s.step === k)!;
  const out = (status: Outcome['status'], message: string): Outcome => ({ status, message, steps, refs: ctx.refs, total_ms: Date.now() - t00 });
  const save = async () => { await onStep(steps, ctx.refs); };

  const totalCredit = ctx.credit.reduce((s, c) => s + c.credit_qty, 0);
  if (!(totalCredit > 0)) return out('refused', 'Nothing is being credited (every counted quantity is 0), so there is nothing to process.');
  if (opts.live && ctx.estimate > opts.maxTotal) return out('refused', `This credit is J$${ctx.estimate.toLocaleString('en-US')}, above the J$${opts.maxTotal.toLocaleString('en-US')} limit set for processing. Raise the limit when you are ready for larger credits.`);

  let st: State;
  try { st = await observe(acu, ctx); } catch (e: any) { return out('failed', String(e?.message ?? e)); }
  const rcStatus = st.rc!.status;
  if (['Canceled', 'Rejected'].includes(rcStatus)) return out('refused', `RC ${ctx.rcNbr} is ${rcStatus}.`);
  if (RC_PAST_RECEIPT.includes(rcStatus) && !st.ship) return out('refused', `RC ${ctx.rcNbr} is ${rcStatus}, so it already has a receipt, but the receipt could not be found. Check it in Acumatica.`);
  if (st.ship) ctx.refs.shipment = st.ship.nbr;
  if (st.cm) { ctx.refs.creditMemo = st.cm.ref; at('prepare_invoice').detail = `credit memo ${st.cm.ref} [${st.cm.status}, customer ${st.cm.customer}, J$${st.cm.amount}, "${st.cm.description.slice(0, 60)}"]`; }

  for (const [key] of STEPS) {
    if (isDone(key, ctx, st)) {
      at(key).status = 'done';
      if (opts.live && opts.upTo === key) { await save(); return out('stopped', `Stopped after "${at(key).label}", as requested (it was already done). Nothing further was run.`); }
      continue;
    }
    if (!opts.live) { at(key).status = 'next'; await save(); return out('preview', `Next step: ${at(key).label}.`); }
    const t0 = Date.now();
    try {
      const detail = await doStep(key, acu, ctx, opts, st);
      at(key).status = 'ran'; at(key).ms = Date.now() - t0; if (detail) at(key).detail = detail;
      await save();
    } catch (e: any) {
      at(key).ms = Date.now() - t0;
      if (e instanceof Waiting) { at(key).status = 'waiting'; at(key).detail = e.message; await save(); return out('waiting', e.message); }
      at(key).status = 'failed'; at(key).detail = String(e?.message ?? e).slice(0, 800); await save();
      return out('failed', `${at(key).label}: ${at(key).detail}`);
    }
    if (opts.upTo === key) return out('stopped', `Stopped after "${at(key).label}", as requested. Run again to continue.`);
  }
  await save();
  return out(opts.live ? 'complete' : 'preview', opts.live ? 'All steps are complete.' : 'Every step is already done.');
}

// ---- individual steps (each verifies its own result) ---------------------------------------------------------
async function doStep(key: StepKey, acu: Acu, ctx: Ctx, opts: Opts, st: State): Promise<string | undefined> {
  const rcRefresh = async () => { const r = await readRc(acu, ctx); if (!r) throw new Error('the RC disappeared'); st.rc = r; return r; };
  const need = <T>(x: T | null | undefined, what: string): T => { if (!x) throw new Error(`${what} is missing`); return x; };

  switch (key) {
    case 'rc_release_hold': {
      const rc = need(st.rc, 'the RC');
      const r = await acu.action('/SalesOrder/OpenSalesOrder', { entity: { id: rc.id } });
      if (!r.ok) {   // fall back to clearing the Hold flag
        const r2 = await acu.put('/SalesOrder', { OrderType: w('RC'), OrderNbr: w(ctx.rcNbr), Hold: w(false) });
        if (!r2.ok) throw new Error(`could not remove the hold (${errText(r)}; then ${errText(r2)})`);
      }
      const now = await rcRefresh();
      if (now.status === 'On Hold') throw new Error('the RC is still On Hold');
      return `now ${now.status}`;
    }
    case 'rc_approve': {
      const rc = need(st.rc, 'the RC');
      if (!opts.approveEndpoint) throw new Waiting(`RC ${ctx.rcNbr} is waiting for approval. The Approve action is not set up for the API yet, so approve it in Acumatica, then run again.`);
      const r = await acu.action(`/entity/${opts.approveEndpoint}/SalesOrder/Approve`, { entity: { id: rc.id } });
      if (!r.ok) throw new Error(`Acumatica refused the approval (${errText(r)}). The API login may not be an approver for RC orders.`);
      const now = await rcRefresh();
      if (now.status === 'Pending Approval') throw new Error('the RC is still Pending Approval after Approve');
      return `now ${now.status}`;
    }
    case 'create_receipt': {
      const rc = need(await readRc(acu, ctx, true), 'the RC');
      st.rc = rc;
      if (rc.status !== 'Open') throw new Error(`the RC is ${rc.status}, not Open, so a receipt cannot be created yet`);
      const wh = rc.warehouse; if (!wh) throw new Error('could not tell which warehouse the RC is for');
      const r = await acu.action('/SalesOrder/SalesOrderCreateReceipt', { entity: { id: rc.id }, parameters: { WarehouseID: w(wh), ShipmentDate: w(`${ctx.today}T00:00:00`) } });
      if (!r.ok) throw new Error(`could not create the receipt (${errText(r)})`);
      let ship: Ship | null = null;
      for (let i = 0; i < 4 && !ship; i++) { ship = await findShip(acu, ctx, ['On Hold', 'Open']); if (!ship) await sleep(400); }
      if (!ship) throw new Error('the receipt was created but could not be found afterwards. Check Acumatica before running again.');
      ctx.refs.shipment = ship.nbr; st.ship = ship;
      return `shipment ${ship.nbr}`;
    }
    case 'shipment_prepare': {
      let ship = need(st.ship, 'the shipment');
      const changed = ship.details.filter(d => { const c = creditFor(ctx, d.orderLine); return c !== undefined && Math.abs(d.shipped - c) > 1e-9; });
      const body: any = { ShipmentNbr: w(ship.nbr), Hold: w(false) };
      if (changed.length) body.Details = changed.map(d => ({ id: d.id, ShippedQty: w(creditFor(ctx, d.orderLine)) }));
      const r = await acu.put('/Shipment?$expand=Details', body);
      if (!r.ok) throw new Error(`could not update the shipment (${errText(r)})`);
      ship = need(await findShip(acu, ctx, []), 'the shipment');
      if (Math.abs(ship.controlQty - ship.shippedQty) > 1e-9) {
        const r2 = await acu.put('/Shipment', { ShipmentNbr: w(ship.nbr), ControlQty: w(ship.shippedQty) });
        if (!r2.ok) throw new Error(`could not set the control quantity (${errText(r2)})`);
        ship = need(await findShip(acu, ctx, []), 'the shipment');
      }
      st.ship = ship;
      if (!shipmentMatchesCounts(ctx, ship)) throw new Error(`the shipment does not match the counts (shipped ${ship.shippedQty}, control ${ship.controlQty}, hold ${ship.hold})`);
      return `shipped ${ship.shippedQty}`;
    }
    case 'confirm_shipment': {
      let ship = need(st.ship, 'the shipment');
      let viaNote = '';
      if (ship.shipVia === '') {          // Acumatica will not confirm a shipment without a Ship Via
        const rv = await acu.put('/Shipment', { ShipmentNbr: w(ship.nbr), ShipVia: w(RC_DEFAULT_SHIP_VIA) });
        if (!rv.ok) throw new Error(`the shipment has no Ship Via and ${RC_DEFAULT_SHIP_VIA} could not be set (${errText(rv)})`);
        ship = need(await findShip(acu, ctx, []), 'the shipment');
        if (ship.shipVia === '') throw new Error(`the shipment still has no Ship Via after setting ${RC_DEFAULT_SHIP_VIA}`);
        st.ship = ship; viaNote = `Ship Via set to ${RC_DEFAULT_SHIP_VIA}, `;
      }
      const r = await acu.action('/Shipment/ConfirmShipment', { entity: { id: ship.id } });
      if (!r.ok) throw new Error(`could not confirm the shipment (${errText(r)})`);
      st.ship = need(await findShip(acu, ctx, []), 'the shipment');
      if (!SHIP_CONFIRMED.includes(st.ship.status)) throw new Error(`the shipment is ${st.ship.status} after Confirm`);
      return `${viaNote}now ${st.ship.status}`;
    }
    case 'prepare_invoice': {
      const ship = need(st.ship, 'the shipment');
      let cm: Cm | null = null;
      if (ship.status === 'Invoiced') {   // the credit memo was already prepared (maybe by an earlier run): never prepare twice
        cm = await findCm(acu, ctx, ['On Hold', 'Pending Approval', 'Balanced', 'Open', 'Closed']);
        if (!cm) throw new Error(`the shipment is already Invoiced but its credit memo could not be matched. ${await candidates(acu, ctx)} Check Acumatica.`);
      } else {
        const r = await acu.action('/Shipment/PrepareInvoice', { entity: { id: ship.id } });
        if (!r.ok) throw new Error(`could not prepare the credit memo (${errText(r)})`);
        for (let i = 0; i < 4 && !cm; i++) { cm = await findCm(acu, ctx, ['On Hold', 'Pending Approval', 'Balanced']); if (!cm) await sleep(400); }
        if (!cm) throw new Error(`the credit memo was prepared but could not be matched. ${await candidates(acu, ctx)} Check Acumatica before running again.`);
      }
      ctx.refs.creditMemo = cm.ref; st.cm = cm;
      return `credit memo ${cm.ref} for J$${cm.amount.toLocaleString('en-US')}`;
    }
    case 'cm_release_hold': {
      const cm = need(st.cm, 'the credit memo');
      const r = await acu.put('/SalesInvoice', { Type: w('Credit Memo'), ReferenceNbr: w(cm.ref), Hold: w(false) });
      if (!r.ok) throw new Error(`could not remove the hold on the credit memo (${errText(r)})`);
      st.cm = need(await findCm(acu, ctx, []), 'the credit memo');
      if (st.cm.status === 'On Hold') throw new Error('the credit memo is still On Hold');
      return `now ${st.cm.status}`;
    }
    case 'cm_approve': {
      const cm = need(st.cm, 'the credit memo');
      if (!opts.approveEndpoint) throw new Waiting(`Credit memo ${cm.ref} is waiting for approval. The Approve action is not set up for the API yet, so approve it in Acumatica, then run again.`);
      const r = await acu.action(`/entity/${opts.approveEndpoint}/SalesInvoice/ARInvApprove`, { entity: { id: cm.id } });
      if (!r.ok) throw new Error(`Acumatica refused the approval (${errText(r)}). The API login may not be an approver for credit memos.`);
      st.cm = need(await findCm(acu, ctx, []), 'the credit memo');
      if (st.cm.status === 'Pending Approval') throw new Error('the credit memo is still Pending Approval after Approve');
      return `now ${st.cm.status}`;
    }
    case 'cm_release': {
      const cm = need(st.cm, 'the credit memo');
      if (cm.status !== 'Balanced') throw new Error(`the credit memo is ${cm.status}, not Balanced, so it cannot be released`);
      const r = await acu.action('/SalesInvoice/ReleaseSalesInvoice', { entity: { id: cm.id } });
      if (!r.ok) throw new Error(`could not release the credit memo (${errText(r)})`);
      st.cm = need(await findCm(acu, ctx, []), 'the credit memo');
      if (!CM_RELEASED.includes(st.cm.status)) throw new Error(`the credit memo is ${st.cm.status} after Release`);
      return `released, balance J$${st.cm.balance.toLocaleString('en-US')}`;
    }
    case 'apply': {
      const cm = need(st.cm, 'the credit memo');
      const ir = await acu.get(`/Invoice?$filter=${q(`Type eq 'Invoice' and ReferenceNbr eq '${ctx.invoiceRef}'`)}&$top=1`);
      if (!ir.ok) throw new Error(`could not read invoice ${ctx.invoiceRef} (${errText(ir)})`);
      const inv = Array.isArray(ir.data) ? ir.data[0] : null;
      if (!inv) throw new Error(`invoice ${ctx.invoiceRef} was not found`);
      const amount = round2(Math.min(cm.balance, Number(V(inv, 'Balance') ?? 0)));
      if (!(amount > 0)) { ctx.refs.applied = 'skipped'; return `invoice ${ctx.invoiceRef} has no open balance, so the credit memo was left unapplied`; }
      // What does Acumatica already hold for this credit memo? (A credit memo from an RC made with "Add Invoice" can be applied to its
      // invoice automatically when it is released; adding a second application on top of that is refused.)
      const pg = await acu.get(`/Payment?$filter=${q(`Type eq 'Credit Memo' and ReferenceNbr eq '${cm.ref}'`)}&$expand=DocumentsToApply&$top=1`);
      const pay = pg.ok && Array.isArray(pg.data) ? pg.data[0] : null;
      const rows: any[] = Array.isArray(pay?.DocumentsToApply) ? pay.DocumentsToApply : [];
      const state = pay ? `credit memo ${cm.ref}: status ${V(pay, 'Status')}, available J$${V(pay, 'AvailableBalance') ?? 0}, applied J$${V(pay, 'AppliedToDocuments') ?? 0}, application rows: ${rows.map(d => `${V(d, 'DocType')} ${V(d, 'ReferenceNbr')} J$${V(d, 'AmountPaid')}`).join('; ') || 'none'}` : `credit memo ${cm.ref}: could not be read as a payment (${errText(pg)})`;
      const existing = rows.find(d => String(V(d, 'ReferenceNbr')) === ctx.invoiceRef && Number(V(d, 'AmountPaid') ?? 0) > 0.004);
      // Every field of an application row as Acumatica holds it (used to compare a row saved by hand with the one this tool sends).
      const dump = (d: any) => JSON.stringify(Object.fromEntries(Object.keys(d ?? {}).filter(k => !['id', 'rowNumber', 'note', 'custom', 'files', '_links', 'delete'].includes(k)).map(k => [k, V(d, k)]))).slice(0, 600);
      let payId: string | undefined = pay?.id;
      if (!existing) {
        // The row Acumatica itself saves (checked on a real credit memo) also carries a write-off reason code and explicit zero write-off /
        // cash-discount amounts; without them the row can be refused ("failed to commit the Adjustments row"). Try that row first, then the plain one.
        const body = (row: Record<string, unknown>) => ({ Type: w('Credit Memo'), ReferenceNbr: w(cm.ref), DocumentsToApply: [row] });
        const plain = { DocType: w('Invoice'), ReferenceNbr: w(ctx.invoiceRef), AmountPaid: w(amount) };
        let pr = await acu.put('/Payment', body({ ...plain, CashDiscountTaken: w(0), BalanceWriteOff: w(0), WriteOffReasonCode: w('WRITEOFF') }));
        if (!pr.ok && pr.status !== 403) pr = await acu.put('/Payment', body(plain));
        if (!pr.ok) throw new Error(pr.status === 403 ? `the API login has no access to Payments and Applications (${errText(pr)})` : `could not add the application (${errText(pr)}). ${state}`);
        payId = pr.data?.id;
      }   // else: the application to this invoice is already there but not released yet, so only release it
      const rr = await acu.action('/Payment/ReleasePayment', { entity: { id: payId } });
      if (!rr.ok) throw new Error(`could not release the application (${errText(rr)}). ${state}`);
      st.cm = need(await findCm(acu, ctx, []), 'the credit memo');
      if (st.cm.balance > 0.004) throw new Error(`the credit memo still has a balance of J$${st.cm.balance} after applying J$${amount}. ${state}`);
      ctx.refs.applied = true;
      return `applied J$${amount.toLocaleString('en-US')} to invoice ${ctx.invoiceRef}${existing ? ` (the application row was already saved: ${dump(existing)})` : ''}`;
    }
  }
}
