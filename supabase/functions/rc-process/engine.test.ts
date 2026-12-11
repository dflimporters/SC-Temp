// Run with: bun test supabase/functions/rc-process/engine.test.ts
// The engine is tested against a SIMULATED Acumatica that follows the manual process Scott showed (RC -> receipt -> shipment ->
// credit memo -> release -> apply). It refuses out-of-order actions like the real thing, so these tests check the engine's
// orchestration, safety and resume logic. They do not prove the live API behaves exactly like the simulator.
import { describe, expect, test } from 'bun:test';
import { runProcess, writeAllowed, STEPS, type Acu, type Ctx, type Opts, type R, type StepKey } from './engine.ts';

const w = (v: unknown) => ({ value: v });
const ok = (data: any = null): R => ({ status: 200, ok: true, data });
const bad = (status: number, message: string): R => ({ status, ok: false, data: { message } });

class Sim implements Acu {
  calls: string[] = [];
  approvalRequired = true; approveWorks = true; paymentForbidden = false; confirmFails = false; invoiceBalance = 1_000_000; rcHoldActionFails = false; blankCmDesc = false; autoApply = false; needsWriteOffCode = false; blankPayFields = false; shipViaBlank = false;
  rc = { id: 'rc-1', nbr: 'C100', status: 'On Hold', wh: '71' };
  lines = [{ no: 1, item: 'A', qty: 5, price: 100 }, { no: 2, item: 'B', qty: 2, price: 0 }, { no: 3, item: 'C', qty: 3, price: 50 }];
  ships: any[] = []; cms: any[] = []; applied: any[] = [];
  get writes() { return this.calls.filter(c => !c.startsWith('GET')); }

  private shipObj(s: any) {
    return { id: s.id, ShipmentNbr: w(s.nbr), Status: w(s.status), Hold: w(s.hold), ShipVia: s.via ? w(s.via) : (this.shipViaBlank ? {} : w('PICKUPTRK01')), ControlQty: w(s.control), ShippedQty: w(s.details.reduce((t: number, d: any) => t + d.shipped, 0)),
      Details: s.details.map((d: any) => ({ id: d.id, LineNbr: w(d.no), OrderLineNbr: w(d.no), OrderNbr: w('C100'), OrderType: w('RC'), ShippedQty: w(d.shipped) })) };
  }
  private cmObj(c: any) {
    const released = ['Open', 'Closed'].includes(c.status);          // like the real thing: Amount is empty until the credit memo is released
    const detail = Math.round((c.amount / 1.15) * 100) / 100;
    return { id: c.id, ReferenceNbr: w(c.ref), Status: w(c.status), Amount: w(released ? c.amount : 0), Balance: w(c.balance), DetailTotal: w(detail), TaxTotal: w(Math.round((c.amount - detail) * 100) / 100), Description: w(c.desc), Type: w('Credit Memo'), CustomerID: w('CUST1'), Details: [{ ShipmentNbr: w('S1'), OrderNbr: w('C100'), OrderType: w('RC') }] };
  }
  private find(path: string, re: RegExp) { return decodeURIComponent(path).match(re)?.[1]; }

  async get(path: string): Promise<R> {
    this.calls.push('GET ' + path.split('?')[0]);
    const p = decodeURIComponent(path);
    if (p.startsWith('/SalesOrder?')) return ok([{ id: this.rc.id, Status: w(this.rc.status), Hold: w(this.rc.status === 'On Hold'), Details: this.lines.map(l => ({ WarehouseID: w(this.rc.wh), LineNbr: w(l.no) })) }]);
    if (p.startsWith('/Shipment/')) { const s = this.ships.find(x => x.nbr === p.split('/')[2].split('?')[0]); return s ? ok(this.shipObj(s)) : bad(404, 'no such shipment'); }
    if (p.startsWith('/Shipment?')) { const st = this.find(p, /Status eq '([^']+)'/); return ok(this.ships.filter(s => s.status === st).map(s => this.shipObj(s))); }
    if (p.startsWith('/Invoice?') && p.includes("Type eq 'Invoice'")) return ok([{ id: 'inv-1', Balance: w(this.invoiceBalance), Status: w('Open') }]);
    if (p.startsWith('/SalesInvoice?')) {      // a credit memo made from a shipment lives in the Sales Order invoices list, keyed by CustomerID
      if (p.includes('Customer eq ')) return bad(400, 'unknown field Customer');
      const ref = this.find(p, /ReferenceNbr eq '([^']+)'/);
      if (ref) return ok(this.cms.filter(c => c.ref === ref).map(c => this.cmObj(c)));
      const st = this.find(p, /Status eq '([^']+)'/); return ok(this.cms.filter(c => c.status === st).map(c => this.cmObj(c)));
    }
    if (p.startsWith('/Payment?')) {
      const ref = this.find(p, /ReferenceNbr eq '([^']+)'/); const c = this.cms.find(x => x.ref === ref); if (!c) return ok([]);
      return ok([{ id: 'pay-' + c.ref, Status: w(c.status), AvailableBalance: this.blankPayFields ? {} : w(c.balance), AppliedToDocuments: this.blankPayFields ? {} : w(0),
        DocumentsToApply: (c.pending ?? []).map((a: any) => ({ DocType: w('Invoice'), ReferenceNbr: w(a.ref), AmountPaid: w(a.amount) })) }]);
    }
    return bad(404, 'unknown GET ' + path);
  }
  async put(path: string, body: any): Promise<R> {
    this.calls.push('PUT ' + path.split('?')[0]);
    const clean = path.split('?')[0];
    if (clean === '/SalesOrder') { this.rc.status = this.approvalRequired ? 'Pending Approval' : 'Open'; return ok({ id: this.rc.id }); }
    if (clean === '/Shipment') {
      const s = this.ships.find(x => x.nbr === body.ShipmentNbr.value); if (!s) return bad(404, 'no such shipment');
      if (body.Hold) { s.hold = body.Hold.value; if (!s.hold && s.status === 'On Hold') s.status = 'Open'; }
      for (const d of body.Details ?? []) { const row = s.details.find((x: any) => x.id === d.id); if (row) row.shipped = d.ShippedQty.value; }
      if (body.ControlQty) s.control = body.ControlQty.value;
      if (body.ShipVia) s.via = body.ShipVia.value;
      return ok(this.shipObj(s));
    }
    if (clean === '/SalesInvoice') {
      const c = this.cms.find(x => x.ref === body.ReferenceNbr.value); if (!c) return bad(404, 'no such credit memo');
      if (body.Hold?.value === false && c.status === 'On Hold') c.status = this.approvalRequired ? 'Pending Approval' : 'Balanced';
      return ok(this.cmObj(c));
    }
    if (clean === '/Payment') {
      if (this.paymentForbidden) return bad(403, 'You have insufficient rights to access the Payment (AR302000) form.');
      const c = this.cms.find(x => x.ref === body.ReferenceNbr.value); if (!c) return bad(404, 'no such credit memo');
      if (this.needsWriteOffCode && !body.DocumentsToApply?.[0]?.WriteOffReasonCode) return { status: 500, ok: false, data: { message: 'Operation failed', error: 'The system failed to commit the Adjustments row.' } };
      if (this.autoApply && c.pending) return { status: 500, ok: false, data: { message: 'Operation failed', error: 'The system failed to commit the Adjustments row.' } };
      c.pending = body.DocumentsToApply.map((d: any) => ({ ref: d.ReferenceNbr.value, amount: d.AmountPaid.value }));
      return ok({ id: 'pay-' + c.ref });
    }
    return bad(404, 'unknown PUT ' + path);
  }
  async action(path: string, body: any): Promise<R> {
    this.calls.push('POST ' + path);
    const id = body.entity?.id;
    if (path === '/SalesOrder/OpenSalesOrder') {
      if (this.rcHoldActionFails) return bad(422, 'action not available');
      if (this.rc.status !== 'On Hold') return bad(409, 'not on hold');
      this.rc.status = this.approvalRequired ? 'Pending Approval' : 'Open'; return ok();
    }
    if (path.endsWith('/SalesOrder/Approve')) { if (!this.approveWorks) return bad(403, 'not an approver'); if (this.rc.status !== 'Pending Approval') return bad(409, 'not pending'); this.rc.status = 'Open'; return ok(); }
    if (path === '/SalesOrder/SalesOrderCreateReceipt') {
      if (this.rc.status !== 'Open') return bad(409, 'order not open');
      if (body.parameters?.WarehouseID?.value !== '71' || !body.parameters?.ShipmentDate?.value) return bad(422, 'parameters missing');
      this.ships.push({ id: 'ship-1', nbr: 'S1', status: 'On Hold', hold: true, control: 0, details: this.lines.map(l => ({ id: 'sd-' + l.no, no: l.no, shipped: l.qty })) });
      this.rc.status = 'Shipping'; return ok();
    }
    const ship = this.ships.find(s => s.id === id);
    if (path === '/Shipment/ConfirmShipment') {
      if (this.confirmFails) return bad(422, 'Control quantity does not match');
      if (this.shipViaBlank && !ship?.via) return bad(500, 'Error in action invocation:\nShip Via is required');
      if (!ship || ship.status !== 'Open') return bad(409, 'shipment not open');
      const total = ship.details.reduce((t: number, d: any) => t + d.shipped, 0);
      if (ship.control !== total) return bad(422, 'Control Quantity does not equal Shipped Quantity');
      ship.status = 'Confirmed'; return ok();
    }
    if (path === '/Shipment/PrepareInvoice') {
      if (ship?.status === 'Invoiced') return bad(500, 'Operation failed');          // already invoiced
      if (!ship || ship.status !== 'Confirmed') return bad(409, 'shipment not confirmed');
      const amount = Math.round(ship.details.reduce((t: number, d: any) => t + d.shipped * (this.lines.find(l => l.no === d.no)!.price), 0) * 1.15 * 100) / 100;
      this.cms.push({ id: 'cm-1', ref: 'CM1', status: 'On Hold', amount, balance: amount, desc: this.blankCmDesc ? '' : '1062608 - found item after delivery' }); ship.status = 'Invoiced'; this.rc.status = 'Completed'; return ok();
    }
    const cm = this.cms.find(c => c.id === id);
    if (path.endsWith('/SalesInvoice/ARInvApprove')) { if (!this.approveWorks) return bad(403, 'not an approver'); if (!cm || cm.status !== 'Pending Approval') return bad(409, 'not pending'); cm.status = 'Balanced'; return ok(); }
    if (path === '/SalesInvoice/ReleaseSalesInvoice') { if (!cm || cm.status !== 'Balanced') return bad(409, 'not balanced'); cm.status = 'Open'; if (this.autoApply) cm.pending = [{ ref: '1062608', amount: cm.balance }]; return ok(); }
    if (path === '/Payment/ReleasePayment') {
      const c = this.cms.find(x => 'pay-' + x.ref === id); if (!c?.pending) return bad(409, 'nothing to release');
      for (const a of c.pending) { c.balance = Math.round((c.balance - a.amount) * 100) / 100; this.invoiceBalance = Math.round((this.invoiceBalance - a.amount) * 100) / 100; this.applied.push(a); }
      c.pending = null; if (c.balance <= 0) c.status = 'Closed'; return ok();
    }
    return bad(404, 'unknown action ' + path);
  }
}

const ctxFor = (credits: [number, number][], estimate: number, refs: Ctx['refs'] = {}): Ctx => ({
  rcNbr: 'C100', invoiceRef: '1062608', customerId: 'CUST1', credit: credits.map(([rc_line, credit_qty]) => ({ rc_line, credit_qty })), estimate, today: '2026-11-30', refs });
const FULL: [number, number][] = [[1, 5], [2, 2], [3, 3]];   // all lines: 5*100 + 0 + 3*50 = 650 -> 747.50 with 15% tax
const FULL_EST = 747.5;
const live = (o: Partial<Opts> = {}): Opts => ({ live: true, maxTotal: 10_000, approveEndpoint: 'DFL/24.200.001', ...o });
const stepStatuses = (o: { steps: { step: string; status: string }[] }) => Object.fromEntries(o.steps.map(s => [s.step, s.status]));

describe('a shipment with no Ship Via', () => {
  test('gets the pickup truck, then confirms, and the rest carries on', async () => {
    const sim = new Sim(); sim.shipViaBlank = true;
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('complete');
    expect(out.steps.find(s => s.step === 'confirm_shipment')!.detail).toContain('Ship Via set to PICKUPTRK01');
    expect(sim.ships[0].via).toBe('PICKUPTRK01');
  });
  test('a shipment that already has one is left alone', async () => {
    const sim = new Sim(); const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.steps.find(s => s.step === 'confirm_shipment')!.detail).not.toContain('Ship Via');
  });
});

describe('happy path', () => {
  test('runs every step in order and ends with the credit applied', async () => {
    const sim = new Sim();
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('complete');
    expect(out.steps.every(s => s.status === 'ran')).toBe(true);
    expect(sim.cms[0].status).toBe('Closed'); expect(sim.cms[0].balance).toBe(0);
    expect(sim.invoiceBalance).toBe(1_000_000 - FULL_EST);
    expect(sim.applied).toEqual([{ ref: '1062608', amount: FULL_EST }]);
    const writeOrder = sim.writes.map(c => c.replace('/entity/DFL/24.200.001', ''));
    expect(writeOrder).toEqual(['POST /SalesOrder/OpenSalesOrder', 'POST /SalesOrder/Approve', 'POST /SalesOrder/SalesOrderCreateReceipt', 'PUT /Shipment', 'PUT /Shipment',
      'POST /Shipment/ConfirmShipment', 'POST /Shipment/PrepareInvoice', 'PUT /SalesInvoice', 'POST /SalesInvoice/ARInvApprove', 'POST /SalesInvoice/ReleaseSalesInvoice', 'PUT /Payment', 'POST /Payment/ReleasePayment']);
    expect(out.refs).toEqual({ shipment: 'S1', creditMemo: 'CM1', applied: true });
  });
  test('every write the engine makes is on the allowlist', async () => {
    const sim = new Sim(); await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    for (const c of sim.writes) { const [m, p] = c.split(' '); expect(writeAllowed(m === 'PUT' ? 'put' : 'action', p, 'DFL/24.200.001')).toBe(true); }
  });
  test('without the approval endpoint, Approve is not allowed at all', () => {
    expect(writeAllowed('action', '/entity/DFL/24.200.001/SalesOrder/Approve', null)).toBe(false);
    expect(writeAllowed('action', '/entity/DFL/24.200.001/SalesOrder/Approve', 'DFL/24.200.001')).toBe(true);
    expect(writeAllowed('action', '/SalesOrder/CancelSalesOrder', 'DFL/24.200.001')).toBe(false);
    expect(writeAllowed('action', '/Payment/VoidPayment', null)).toBe(false);
    expect(writeAllowed('put', '/Customer', null)).toBe(false);
  });
});

describe('preview and safety', () => {
  test('preview makes no writes and names the next step', async () => {
    const sim = new Sim(); const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live({ live: false }));
    expect(out.status).toBe('preview'); expect(sim.writes).toEqual([]);
    expect(stepStatuses(out).rc_release_hold).toBe('next');
  });
  test('refuses a credit above the limit and a zero credit, without touching anything', async () => {
    const sim = new Sim();
    const big = await runProcess(sim, ctxFor(FULL, 25_000), live({ maxTotal: 10_000 }));
    expect(big.status).toBe('refused'); expect(big.message).toContain('limit');
    const zero = await runProcess(sim, ctxFor([[1, 0], [2, 0], [3, 0]], 0), live());
    expect(zero.status).toBe('refused');
    expect(sim.calls).toEqual([]);
  });
  test('refuses a cancelled RC, and a completed RC whose receipt cannot be found', async () => {
    const a = new Sim(); a.rc.status = 'Canceled'; expect((await runProcess(a, ctxFor(FULL, FULL_EST), live())).status).toBe('refused'); expect(a.writes).toEqual([]);
    const b = new Sim(); b.rc.status = 'Completed'; expect((await runProcess(b, ctxFor(FULL, FULL_EST), live())).status).toBe('refused'); expect(b.writes).toEqual([]);
  });
});

describe('stop, resume and re-run', () => {
  test('upTo stops after the named step; a later run continues from there without repeating anything', async () => {
    const sim = new Sim();
    const first = await runProcess(sim, ctxFor(FULL, FULL_EST), live({ upTo: 'create_receipt' }));
    expect(first.status).toBe('stopped');
    expect(stepStatuses(first).create_receipt).toBe('ran'); expect(stepStatuses(first).shipment_prepare).toBe('pending');
    const before = sim.writes.length;
    const second = await runProcess(sim, ctxFor(FULL, FULL_EST, first.refs), live());
    expect(second.status).toBe('complete');
    expect(sim.ships.length).toBe(1);                                    // no second receipt
    expect(stepStatuses(second).rc_release_hold).toBe('done'); expect(stepStatuses(second).create_receipt).toBe('done');
    expect(sim.writes.slice(before).some(c => c.includes('OpenSalesOrder') || c.includes('CreateReceipt'))).toBe(false);
  });
  test('running again when everything is done changes nothing', async () => {
    const sim = new Sim(); const a = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    const before = sim.writes.length;
    const b = await runProcess(sim, ctxFor(FULL, FULL_EST, a.refs), live());
    expect(b.status).toBe('complete'); expect(b.steps.every(s => s.status === 'done')).toBe(true); expect(sim.writes.length).toBe(before);
  });
  test('resumes even without saved references by finding the documents', async () => {
    const sim = new Sim();
    await runProcess(sim, ctxFor(FULL, FULL_EST), live({ upTo: 'shipment_prepare' }));
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());           // refs lost
    expect(out.status).toBe('complete'); expect(sim.ships.length).toBe(1);
  });
});

describe('approvals', () => {
  test('with no approval endpoint, stops at the RC approval and says what to do; resumes after a manual approval', async () => {
    const sim = new Sim();
    const a = await runProcess(sim, ctxFor(FULL, FULL_EST), live({ approveEndpoint: null }));
    expect(a.status).toBe('waiting'); expect(a.message).toContain('approve it in Acumatica');
    expect(stepStatuses(a).rc_approve).toBe('waiting');
    sim.rc.status = 'Open';                                                      // Scott approves by hand
    const b = await runProcess(sim, ctxFor(FULL, FULL_EST, a.refs), live({ approveEndpoint: null }));
    expect(b.status).toBe('waiting'); expect(b.message).toContain('Credit memo');   // now waiting on the credit memo approval
    sim.cms[0].status = 'Balanced';
    const c = await runProcess(sim, ctxFor(FULL, FULL_EST, b.refs), live({ approveEndpoint: null }));
    expect(c.status).toBe('complete');
    expect(sim.writes.some(x => x.includes('Approve'))).toBe(false);            // never tried to approve through the API
  });
  test('if Acumatica refuses the approval, the run fails with a clear reason and goes no further', async () => {
    const sim = new Sim(); sim.approveWorks = false;
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('failed'); expect(out.message).toContain('approver');
    expect(sim.ships.length).toBe(0);
  });
  test('when no approval is needed, the approve steps are simply done', async () => {
    const sim = new Sim(); sim.approvalRequired = false;
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live({ approveEndpoint: null }));
    expect(out.status).toBe('complete');
    expect(stepStatuses(out).rc_approve).toBe('done'); expect(stepStatuses(out).cm_approve).toBe('done');
  });
});

describe('counts and edge cases', () => {
  test('a short count ships and credits only what was counted', async () => {
    const sim = new Sim();
    const credits: [number, number][] = [[1, 3], [2, 2], [3, 0]];          // 3*100 + 0 + 0 = 300 -> 345.00
    const out = await runProcess(sim, ctxFor(credits, 345), live());
    expect(out.status).toBe('complete');
    expect(sim.ships[0].details.map((d: any) => d.shipped)).toEqual([3, 2, 0]);
    expect(sim.cms[0].amount).toBe(345); expect(sim.applied[0].amount).toBe(345);
  });
  test('the credit memo is not matched if its amount differs from the counted credit', async () => {
    const sim = new Sim();
    const out = await runProcess(sim, ctxFor(FULL, 100), live());             // wrong expectation
    expect(out.status).toBe('failed'); expect(stepStatuses(out).prepare_invoice).toBe('failed');
    expect(sim.cms[0].status).toBe('On Hold');                                // nothing released
  });
  test('a failing step stops the run and leaves a clean state to continue from', async () => {
    const sim = new Sim(); sim.confirmFails = true;
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('failed'); expect(stepStatuses(out).confirm_shipment).toBe('failed'); expect(stepStatuses(out).prepare_invoice).toBe('pending');
    sim.confirmFails = false;
    const again = await runProcess(sim, ctxFor(FULL, FULL_EST, out.refs), live());
    expect(again.status).toBe('complete'); expect(sim.ships.length).toBe(1);
  });
  test('falls back to clearing the hold if the Open action is not available', async () => {
    const sim = new Sim(); sim.rcHoldActionFails = true;
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('complete'); expect(sim.writes[1]).toBe('PUT /SalesOrder');
  });
  test('no access to Payments and Applications: stops after releasing the credit memo, with the reason', async () => {
    const sim = new Sim(); sim.paymentForbidden = true;
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('failed'); expect(out.message).toContain('Payments and Applications');
    expect(stepStatuses(out).cm_release).toBe('ran'); expect(sim.cms[0].status).toBe('Open');
  });
  test('an invoice with no open balance: the credit memo is left unapplied, and that is reported', async () => {
    const sim = new Sim(); sim.invoiceBalance = 0;
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('complete'); expect(out.refs.applied).toBe('skipped');
    expect(out.steps.find(s => s.step === 'apply')!.detail).toContain('no open balance');
    expect(sim.applied).toEqual([]);
  });
  test('the step list is complete and in order', () => {
    expect(STEPS.map(s => s[0])).toEqual<StepKey[]>(['rc_release_hold', 'rc_approve', 'create_receipt', 'shipment_prepare', 'confirm_shipment', 'prepare_invoice', 'cm_release_hold', 'cm_approve', 'cm_release', 'apply']);
  });
});

describe('regressions from the first live test (2026-11-30)', () => {
  test('a credit memo whose Amount is still empty (before release) is still found by its detail total + tax', async () => {
    const sim = new Sim();
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live({ upTo: 'prepare_invoice' }));
    expect(out.status).toBe('stopped'); expect(stepStatuses(out).prepare_invoice).toBe('ran');
    expect(out.refs.creditMemo).toBe('CM1');
    expect(sim.cms[0].status).toBe('On Hold');
  });
  test('stop-after still stops when that step was already done: nothing after it runs', async () => {
    const sim = new Sim(); sim.approvalRequired = false; sim.rc.status = 'Open';          // RC already approved, like the first run
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live({ upTo: 'rc_approve' }));
    expect(out.status).toBe('stopped'); expect(out.message).toContain('already done');
    expect(sim.writes).toEqual([]); expect(sim.ships.length).toBe(0);
  });
  test('a shipment that is already Invoiced is never prepared again; the existing credit memo is found and used', async () => {
    const sim = new Sim();
    const first = await runProcess(sim, ctxFor(FULL, FULL_EST), live({ upTo: 'prepare_invoice' }));
    const before = sim.calls.filter(c => c.includes('PrepareInvoice')).length;
    const again = await runProcess(sim, ctxFor(FULL, FULL_EST, { shipment: first.refs.shipment }), live());   // credit memo reference was never saved
    expect(again.status).toBe('complete');
    expect(sim.calls.filter(c => c.includes('PrepareInvoice')).length).toBe(before);
    expect(sim.cms.length).toBe(1);
  });
  test('if the credit memo cannot be matched on an Invoiced shipment, it stops, lists what it found, and does not call Prepare again', async () => {
    const sim = new Sim();
    const first = await runProcess(sim, ctxFor(FULL, FULL_EST), live({ upTo: 'prepare_invoice' }));
    const before = sim.calls.filter(c => c.includes('PrepareInvoice')).length;
    const out = await runProcess(sim, ctxFor(FULL, 100, { shipment: first.refs.shipment }), live());       // wrong expected amount
    expect(out.status).toBe('failed'); expect(out.message).toContain('CM1'); expect(out.message).toContain('expected J$100');
    expect(sim.calls.filter(c => c.includes('PrepareInvoice')).length).toBe(before);
  });
});

describe('RC with a blank description', () => {
  test('the credit memo has no invoice number in its description, so it is found through its shipment and runs to the end', async () => {
    const sim = new Sim(); sim.blankCmDesc = true;
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('complete');
    expect(out.refs.creditMemo).toBe('CM1');
    expect(sim.applied).toEqual([{ ref: '1062608', amount: FULL_EST }]);
  });
  test('a blank-description credit memo for another shipment is not taken', async () => {
    const sim = new Sim(); sim.blankCmDesc = true;
    const ctx = ctxFor(FULL, FULL_EST); ctx.rcNbr = 'C100';
    // another customer's memo with the same amount but different shipment/order must not match
    sim.cms.push({ id: 'cm-x', ref: 'CMX', status: 'On Hold', amount: FULL_EST, balance: FULL_EST, desc: '' });
    const orig = sim.get.bind(sim);
    sim.get = async (p: string) => { const r = await orig(p); if (decodeURIComponent(p).startsWith('/SalesInvoice?') && Array.isArray(r.data)) r.data = r.data.map((o: any) => o.ReferenceNbr.value === 'CMX' ? { ...o, Details: [{ ShipmentNbr: w('S99'), OrderNbr: w('C999') }] } : o); return r; };
    const out = await runProcess(sim, ctx, live());
    expect(out.refs.creditMemo).toBe('CM1');
  });
});

describe('a credit memo that Acumatica already applied to the invoice when it was released', () => {
  test('the pending application is released, not added a second time', async () => {
    const sim = new Sim(); sim.autoApply = true;
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('complete');
    expect(sim.writes.filter(c => c === 'PUT /Payment').length).toBe(0);
    expect(sim.applied).toEqual([{ ref: '1062608', amount: FULL_EST }]);
  });
  test('when adding the application is refused, the error says what Acumatica holds for the credit memo', async () => {
    const sim = new Sim(); sim.paymentForbidden = false;
    const orig = sim.put.bind(sim);
    sim.put = async (p: string, b: any) => p.split('?')[0] === '/Payment' ? { status: 500, ok: false, data: { message: 'Operation failed', error: 'The system failed to commit the Adjustments row.' } } : orig(p, b);
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('failed');
    expect(out.message).toContain('The system failed to commit the Adjustments row.');
    expect(out.message).toContain('credit memo CM1: status Open');
  });
});

describe('the application row', () => {
  test('is sent with the write-off reason code and zero write-off / cash discount, like the row Acumatica saves', async () => {
    const sim = new Sim(); sim.needsWriteOffCode = true;
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('complete');
    expect(sim.applied).toEqual([{ ref: '1062608', amount: FULL_EST }]);
  });
  test('falls back to the plain row if Acumatica refuses the enriched one', async () => {
    const sim = new Sim(); const seen: any[] = [];
    const orig = sim.put.bind(sim);
    sim.put = async (p: string, b: any) => { if (p.split('?')[0] === '/Payment') { seen.push(b.DocumentsToApply[0]); if (b.DocumentsToApply[0].WriteOffReasonCode) return { status: 500, ok: false, data: { message: 'Operation failed' } }; } return orig(p, b); };
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('complete');
    expect(seen.length).toBe(2); expect(seen[1].WriteOffReasonCode).toBeUndefined();
  });
});

describe('blank Acumatica fields', () => {
  test('a refused application reports the credit memo state without "[object Object]" when fields come back as {}', async () => {
    const sim = new Sim(); sim.blankPayFields = true;
    const orig = sim.put.bind(sim);
    sim.put = async (p: string, b: any) => (p.split('?')[0] === '/Payment' ? { status: 500, ok: false, data: { message: 'Operation failed' } } : orig(p, b));
    const out = await runProcess(sim, ctxFor(FULL, FULL_EST), live());
    expect(out.status).toBe('failed');
    expect(out.message).not.toContain('[object Object]');
    expect(out.message).toContain('available J$0, applied J$0');
  });
});
