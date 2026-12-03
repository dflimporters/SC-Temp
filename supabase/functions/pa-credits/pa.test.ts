// Run with: bun test supabase/functions/pa-credits/pa.test.ts
import { describe, expect, test } from 'bun:test';
import { PA_ITEM, isPriceAdjustmentCreate, processMemo, writeAllowed, type Acu, type R } from './engine.ts';
import { buildPayload, calcPicks, createMemo, mapInvoice, readInvoice, taxRateFor, type Invoice } from './pa.ts';

const w = (v: unknown) => ({ value: v });
const ok = (data: any): R => ({ status: 200, ok: true, data });
const bad = (status: number, message: string): R => ({ status, ok: false, data: { message } });
const APPROVE = '/entity/DFL/1.0.001/Invoice/Approve';

const invObj = () => ({
  id: 'inv-1', ReferenceNbr: w('1064008'), Type: w('Invoice'), Status: w('Open'), Customer: w('C000001943'), Date: w('2026-12-01T00:00:00+00:00'), Description: {}, Amount: w(315157.5), TaxTotal: w(41107.5),
  Details: [
    { LineNbr: w(1), InventoryID: w('10004004'), TransactionDescription: w('Hyplast 24oz. Round PP Container and Lid - BN24R - 150/150'), Qty: w(30), UnitPrice: w(9135), UOM: w('CASE'), Amount: w(274050), TaxCategory: w('TAXABLE') },
    { LineNbr: w(2), InventoryID: w('10000100'), TransactionDescription: w('Salt 25kg'), Qty: w(10), UnitPrice: w(1200), UOM: w('BAG'), Amount: w(12000), TaxCategory: w('EXEMPT') },
    { LineNbr: w(3), InventoryID: w('FREIGHT'), TransactionDescription: w('Freight'), Qty: w(0), UnitPrice: w(0), Amount: w(0) },
  ],
});
const inv = (): Invoice => mapInvoice(invObj());

describe('working out the adjustment', () => {
  test('difference x quantity, tax estimated only on taxable lines', () => {
    const c = calcPicks(inv(), [{ lineNbr: 1, newPrice: 9000, qty: 30 }, { lineNbr: 2, newPrice: 1150, qty: 4 }]);
    expect(c.lines[0].diff).toBe(135); expect(c.lines[0].amount).toBe(4050); expect(c.lines[0].taxEst).toBe(607.5);
    expect(c.lines[1].diff).toBe(50); expect(c.lines[1].amount).toBe(200); expect(c.lines[1].taxEst).toBe(0);
    expect(c.subtotal).toBe(4250); expect(c.totalEst).toBe(4857.5);
  });
  test('refuses anything that would credit too much or nothing', () => {
    expect(() => calcPicks(inv(), [])).toThrow(/at least one/);
    expect(() => calcPicks(inv(), [{ lineNbr: 1, newPrice: 9135, qty: 1 }])).toThrow(/lower than/);
    expect(() => calcPicks(inv(), [{ lineNbr: 1, newPrice: 9500, qty: 1 }])).toThrow(/lower than/);
    expect(() => calcPicks(inv(), [{ lineNbr: 1, newPrice: 9000, qty: 31 }])).toThrow(/more than was invoiced/);
    expect(() => calcPicks(inv(), [{ lineNbr: 1, newPrice: 9000, qty: 0 }])).toThrow(/quantity/);
    expect(() => calcPicks(inv(), [{ lineNbr: 1, newPrice: NaN, qty: 1 }])).toThrow(/new price/);
    expect(() => calcPicks(inv(), [{ lineNbr: 9, newPrice: 1, qty: 1 }])).toThrow(/not on invoice/);
    expect(() => calcPicks(inv(), [{ lineNbr: 3, newPrice: 0, qty: 1 }])).toThrow(/no quantity and price/);
    expect(() => calcPicks(inv(), [{ lineNbr: 1, newPrice: 9000, qty: 1 }, { lineNbr: 1, newPrice: 9000, qty: 1 }])).toThrow(/twice/);
  });
  test('a zero new price credits the whole price; rounding never gives a bigger credit than diff x qty', () => {
    expect(calcPicks(inv(), [{ lineNbr: 2, newPrice: 0, qty: 10 }]).subtotal).toBe(12000);
    expect(calcPicks(inv(), [{ lineNbr: 1, newPrice: 9134.995, qty: 3 }]).lines[0].amount).toBeCloseTo(0.02, 2);
  });
  test('tax rate', () => { expect(taxRateFor('TAXABLE')).toBe(0.15); expect(taxRateFor('EXEMPT')).toBe(0); expect(taxRateFor(null)).toBe(0); });
});

describe('the credit memo that is built', () => {
  test('PRICE ADJUSTMENT item, product description copied, price is the difference, tax category copied', () => {
    const c = calcPicks(inv(), [{ lineNbr: 1, newPrice: 9000, qty: 30 }, { lineNbr: 2, newPrice: 1150, qty: 4 }]);
    const body: any = buildPayload(inv(), c.lines);
    expect(body.Type.value).toBe('Credit Memo'); expect(body.Customer.value).toBe('C000001943'); expect(body.Hold.value).toBe(true);
    expect(body.Description.value).toBe('Price adjustment - Invoice 1064008');
    expect(body.Details[0]).toEqual({ InventoryID: w(PA_ITEM), TransactionDescription: w('Hyplast 24oz. Round PP Container and Lid - BN24R - 150/150'), Qty: w(30), UnitPrice: w(135), TaxCategory: w('TAXABLE') });
    expect(body.Details[1].UnitPrice.value).toBe(50); expect(body.Details[1].TaxCategory.value).toBe('EXEMPT');
    expect(isPriceAdjustmentCreate(body)).toBe(true);
  });
  test('the write allowlist accepts only that shape', () => {
    const body: any = buildPayload(inv(), calcPicks(inv(), [{ lineNbr: 1, newPrice: 9000, qty: 1 }]).lines);
    expect(writeAllowed('put', '/Invoice', body, null)).toBe(true);
    expect(writeAllowed('put', '/Invoice', { Type: w('Credit Memo'), ReferenceNbr: w('C1'), Hold: w(false) }, null)).toBe(true);
    const wrongItem = structuredClone(body); wrongItem.Details[0].InventoryID.value = '10004004';
    expect(writeAllowed('put', '/Invoice', wrongItem, null)).toBe(false);
    const notHold = structuredClone(body); notHold.Hold.value = false;
    expect(writeAllowed('put', '/Invoice', notHold, null)).toBe(false);
    const invoiceType = structuredClone(body); invoiceType.Type.value = 'Invoice';
    expect(writeAllowed('put', '/Invoice', invoiceType, null)).toBe(false);
    const neg = structuredClone(body); neg.Details[0].UnitPrice.value = -5;
    expect(writeAllowed('put', '/Invoice', neg, null)).toBe(false);
    const extra = structuredClone(body); extra.Details[0].Account = w('4000');
    expect(writeAllowed('put', '/Invoice', extra, null)).toBe(false);
    expect(writeAllowed('put', '/Invoice', { ...body, Date: w('2020-01-01') }, null)).toBe(false);
    expect(writeAllowed('put', '/SalesOrder', body, null)).toBe(false);
  });
});

// A small Acumatica for the create flow.
class Sim implements Acu {
  memos: any[] = []; writes: string[] = []; createFails = false; mangle = false; approve = true;
  async get(p: string): Promise<R> {
    const d = decodeURIComponent(p); const ref = /ReferenceNbr eq '([^']+)'/.exec(d)?.[1];
    if (/Type eq 'Invoice'/.test(d)) return ok(ref === '1064008' ? [invObj()] : []);
    return ok(this.memos.filter(m => m.ReferenceNbr.value === ref));
  }
  async put(p: string, b: any): Promise<R> {
    this.writes.push('PUT ' + p);
    if (b.ReferenceNbr) { const m = this.memos.find(x => x.ReferenceNbr.value === b.ReferenceNbr.value); if (m) { m.Hold = w(false); m.Status = w(this.approve ? 'Pending Approval' : 'Balanced'); } return ok(m); }
    if (this.createFails) return bad(500, 'The customer is on hold');
    const m = { id: 'cm-1', ReferenceNbr: w('C099999'), Type: w('Credit Memo'), Status: w('On Hold'), Hold: w(true), Customer: b.Customer, Description: b.Description, Amount: w(4857.5), TaxTotal: w(607.5),
      Details: b.Details.map((d: any, i: number) => ({ LineNbr: w(i + 1), ...d, ...(this.mangle ? { UnitPrice: w(1) } : {}) })) };
    this.memos.push(m); return ok(m);
  }
  async action(p: string, b: any): Promise<R> {
    this.writes.push('POST ' + p); const m = this.memos.find(x => x.id === b.entity?.id); if (!m) return bad(500, 'none');
    if (p === APPROVE) m.Status = w('Balanced'); else if (p === '/Invoice/ReleaseInvoice') m.Status = w('Open'); else return bad(404, 'unknown');
    return ok(null);
  }
}

describe('creating the memo in Acumatica', () => {
  const calc = () => calcPicks(inv(), [{ lineNbr: 1, newPrice: 9000, qty: 30 }]).lines;
  test('reads the invoice, creates the memo On Hold and checks it back', async () => {
    const sim = new Sim(); const i = await readInvoice(sim, '1064008');
    expect(i?.lines.length).toBe(3); expect(await readInvoice(sim, 'nope')).toBeNull();
    const made = await createMemo(sim, i!, calc());
    expect(made.ref).toBe('C099999'); expect(made.status).toBe('On Hold'); expect(sim.writes).toEqual(['PUT /Invoice']);
  });
  test('a create that Acumatica refuses reports the reason and writes nothing else', async () => {
    const sim = new Sim(); sim.createFails = true;
    await expect(createMemo(sim, inv(), calc())).rejects.toThrow(/customer is on hold/);
  });
  test('a memo that does not read back the same is reported and left On Hold', async () => {
    const sim = new Sim(); sim.mangle = true;
    await expect(createMemo(sim, inv(), calc())).rejects.toThrow(/does not match what was asked/);
  });
  test('release runs the three steps for a memo that has no "bad" line', async () => {
    const sim = new Sim(); await createMemo(sim, inv(), calc());
    const out = await processMemo(sim, 'C099999', { live: true, requireBad: false, getApprovePath: async () => APPROVE });
    expect(out.status).toBe('complete'); expect(sim.memos[0].Status.value).toBe('Open');
    expect(sim.writes).toEqual(['PUT /Invoice', 'PUT /Invoice', 'POST ' + APPROVE, 'POST /Invoice/ReleaseInvoice']);
  });
  test('the Bad Goods check is still on by default', async () => {
    const sim = new Sim(); await createMemo(sim, inv(), calc());
    const out = await processMemo(sim, 'C099999', { live: true, getApprovePath: async () => APPROVE });
    expect(out.status).toBe('refused');
  });
});
