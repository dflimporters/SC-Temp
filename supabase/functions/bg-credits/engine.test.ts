// Run with: bun test supabase/functions/bg-credits/engine.test.ts
import { describe, expect, test } from 'bun:test';
import { isBadText, listMemos, mapMemo, processMemo, writeAllowed, APPROVE_PATH, type Acu, type R } from './engine.ts';

const w = (v: unknown) => ({ value: v });
const ok = (data: any): R => ({ status: 200, ok: true, data });
const bad = (status: number, message: string): R => ({ status, ok: false, data: { message } });
const APPROVE = '/entity/DFL/1.0.001/Invoice/Approve';

type SimMemo = { id: string; ref: string; status: string; descr: string[]; type?: string; customer?: string };
// A small Acumatica: the Invoice entity (Invoices and Memos). Remove hold goes to Pending Approval (approval required) or Balanced.
class Sim implements Acu {
  memos: SimMemo[]; approvalRequired = true; holdWorks = true; approveWorks = true; releaseWorks = true; writes: string[] = [];
  constructor(memos: SimMemo[]) { this.memos = memos; }
  obj(m: SimMemo) {
    return { id: m.id, ReferenceNbr: w(m.ref), Type: w(m.type ?? 'Credit Memo'), Status: w(m.status), Hold: w(m.status === 'On Hold'), Customer: w(m.customer ?? 'C000008829'), Description: {}, Date: w('2026-12-01T00:00:00+00:00'),
      Amount: {}, TaxTotal: w(0), Details: m.descr.map((d, i) => ({ LineNbr: w(i + 1), TransactionDescription: w(d), Qty: w(1), Amount: w(100 + i), ExtendedPrice: w(100 + i) })) };
  }
  find(p: string, re: RegExp) { const m = re.exec(decodeURIComponent(p)); return m ? m[1] : null; }
  async get(p: string): Promise<R> {
    if (!p.startsWith('/Invoice?')) return bad(404, 'unknown GET ' + p);
    const ref = this.find(p, /ReferenceNbr eq '([^']+)'/); const st = this.find(p, /Status eq '([^']+)'/);
    return ok(this.memos.filter(m => (ref ? m.ref === ref : m.status === st) && (m.type ?? 'Credit Memo') === 'Credit Memo').map(m => this.obj(m)));
  }
  async put(p: string, body: any): Promise<R> {
    this.writes.push('PUT ' + p);
    const m = this.memos.find(x => x.ref === body.ReferenceNbr?.value); if (!m) return bad(404, 'not found');
    if (this.holdWorks && body.Hold?.value === false && m.status === 'On Hold') m.status = this.approvalRequired ? 'Pending Approval' : 'Balanced';
    return ok(this.obj(m));
  }
  async action(p: string, body: any): Promise<R> {
    this.writes.push('POST ' + p);
    const m = this.memos.find(x => x.id === body.entity?.id); if (!m) return bad(500, 'No entity satisfies the condition.');
    if (p === APPROVE) { if (!this.approveWorks) return bad(500, 'refused'); if (m.status === 'Pending Approval') m.status = 'Balanced'; return ok(null); }
    if (p === '/Invoice/ReleaseInvoice') { if (!this.releaseWorks) return bad(500, 'refused'); if (m.status === 'Balanced') m.status = 'Open'; return ok(null); }
    return bad(404, 'unknown action ' + p);
  }
}
const live = (approve: string | null = APPROVE) => ({ live: true, getApprovePath: async () => approve });
const memo = (o: Partial<SimMemo> = {}): SimMemo => ({ id: 'id-1', ref: 'C092536', status: 'On Hold', descr: ['Ol Timez Mackerel', 'Bad Goods: 40101-Sept 01,2026'], ...o });

describe('which lines count as bad goods', () => {
  test('anything with "bad" in it, any case or spacing', () => {
    for (const s of ['Bad Goods: 40101-Sept 01,2026', 'bad goods', 'BAD  GOODS', 'Bad-goods', 'badgoods', 'Returned - bad stock']) expect(isBadText(s)).toBe(true);
    for (const s of ['Ol Timez Mackerel', '', null, undefined, 'Clean & White Bleach']) expect(isBadText(s as any)).toBe(false);
  });
  test('only credit memos with a bad line are listed', async () => {
    const sim = new Sim([memo(), memo({ id: 'id-2', ref: 'C2', descr: ['Plain line'] }), memo({ id: 'id-3', ref: 'C3', status: 'Pending Approval', descr: ['bad goods'] }), memo({ id: 'id-4', ref: 'C4', status: 'Open', descr: ['bad goods'] })]);
    const list = await listMemos(sim);
    expect(list.map(m => m.ref).sort()).toEqual(['C092536', 'C3']);
    expect(list[0].badLines.length).toBe(1);
  });
  test('blank Acumatica fields never print as objects, and the total is the lines plus tax when Amount is empty', () => {
    const m = mapMemo(new Sim([]).obj(memo()));
    expect(m.description).toBe('');
    expect(m.total).toBe(201);
    expect(JSON.stringify(m)).not.toContain('object Object');
  });
});

describe('processing one credit memo', () => {
  test('On Hold: remove hold, approve, release, in that order, and nothing else', async () => {
    const sim = new Sim([memo()]);
    const out = await processMemo(sim, 'C092536', live());
    expect(out.status).toBe('complete');
    expect(sim.memos[0].status).toBe('Open');
    expect(sim.writes).toEqual(['PUT /Invoice', 'POST ' + APPROVE, 'POST /Invoice/ReleaseInvoice']);
    expect(out.steps.map(s => s.status)).toEqual(['ran', 'ran', 'ran']);
  });
  test('no approval needed: the approve step is skipped', async () => {
    const sim = new Sim([memo()]); sim.approvalRequired = false;
    const out = await processMemo(sim, 'C092536', live());
    expect(out.status).toBe('complete');
    expect(sim.writes).toEqual(['PUT /Invoice', 'POST /Invoice/ReleaseInvoice']);
    expect(out.steps.map(s => s.status)).toEqual(['ran', 'done', 'ran']);
  });
  test('carries on from Pending Approval and from Balanced; never repeats a finished step', async () => {
    const a = new Sim([memo({ status: 'Pending Approval' })]); expect((await processMemo(a, 'C092536', live())).status).toBe('complete'); expect(a.writes).toEqual(['POST ' + APPROVE, 'POST /Invoice/ReleaseInvoice']);
    const b = new Sim([memo({ status: 'Balanced' })]); expect((await processMemo(b, 'C092536', live())).status).toBe('complete'); expect(b.writes).toEqual(['POST /Invoice/ReleaseInvoice']);
  });
  test('already released: nothing is written', async () => {
    const sim = new Sim([memo({ status: 'Open' })]);
    const out = await processMemo(sim, 'C092536', live());
    expect(out.status).toBe('complete'); expect(sim.writes).toEqual([]);
  });
  test('a memo with no bad line, or one that is not found, is refused and left alone', async () => {
    const sim = new Sim([memo({ descr: ['Plain line'] })]);
    expect((await processMemo(sim, 'C092536', live())).status).toBe('refused');
    expect((await processMemo(sim, 'NOPE', live())).status).toBe('refused');
    expect(sim.writes).toEqual([]);
  });
  test('a memo in a status we do not handle (Rejected, Voided) is refused', async () => {
    const sim = new Sim([memo({ status: 'Rejected' })]);
    const out = await processMemo(sim, 'C092536', live());
    expect(out.status).toBe('refused'); expect(sim.writes).toEqual([]);
  });
  test('a preview reads only and says what is next', async () => {
    const sim = new Sim([memo()]);
    const out = await processMemo(sim, 'C092536', { live: false, getApprovePath: async () => APPROVE });
    expect(out.status).toBe('preview'); expect(out.message).toContain('Remove hold'); expect(sim.writes).toEqual([]);
  });
  test('Approve not set up for Invoices and Memos: stops at waiting, tells the admin what to add, hold already removed', async () => {
    const sim = new Sim([memo()]);
    const out = await processMemo(sim, 'C092536', live(null));
    expect(out.status).toBe('waiting'); expect(out.message).toContain('Invoice entity'); expect(sim.memos[0].status).toBe('Pending Approval');
    expect(sim.writes).toEqual(['PUT /Invoice']);
  });
  test('each step is verified: a hold that does not come off, a refused approval and a refused release all stop the run', async () => {
    const a = new Sim([memo()]); a.holdWorks = false; const oa = await processMemo(a, 'C092536', live());
    expect(oa.status).toBe('failed'); expect(oa.message).toContain('still On Hold');
    const b = new Sim([memo()]); b.approveWorks = false; const ob = await processMemo(b, 'C092536', live());
    expect(ob.status).toBe('failed'); expect(ob.message).toContain('refused the approval'); expect(b.memos[0].status).toBe('Pending Approval');
    const c = new Sim([memo({ status: 'Balanced' })]); c.releaseWorks = false; const oc = await processMemo(c, 'C092536', live());
    expect(oc.status).toBe('failed'); expect(oc.message).toContain('could not release');
  });
});

describe('the write allowlist', () => {
  test('only: take the hold off one memo, release, and the Invoice approve action', () => {
    expect(writeAllowed('put', '/Invoice', { Type: w('Credit Memo'), ReferenceNbr: w('C1'), Hold: w(false) }, null)).toBe(true);
    expect(writeAllowed('put', '/Invoice', { Type: w('Credit Memo'), ReferenceNbr: w('C1'), Hold: w(false), Description: w('x') }, null)).toBe(false);
    expect(writeAllowed('put', '/Invoice', { Type: w('Credit Memo'), ReferenceNbr: w('C1') }, null)).toBe(false);
    expect(writeAllowed('put', '/Payment', { Type: w('Credit Memo'), ReferenceNbr: w('C1'), Hold: w(false) }, null)).toBe(false);
    expect(writeAllowed('put', '/SalesInvoice', { Type: w('Credit Memo'), ReferenceNbr: w('C1'), Hold: w(false) }, null)).toBe(false);
    expect(writeAllowed('action', '/Invoice/ReleaseInvoice', {}, null)).toBe(true);
    expect(writeAllowed('action', APPROVE, {}, APPROVE)).toBe(true);
    expect(writeAllowed('action', APPROVE, {}, null)).toBe(false);
    expect(writeAllowed('action', '/Invoice/ReverseInvoice', {}, APPROVE)).toBe(false);
    expect(writeAllowed('action', '/Payment/ReleasePayment', {}, APPROVE)).toBe(false);
    expect(writeAllowed('action', '/entity/DFL/1.0.001/SalesInvoice/ARInvApprove', {}, '/entity/DFL/1.0.001/SalesInvoice/ARInvApprove')).toBe(false);
  });
  test('the approve path must look like an Invoice approve action', () => {
    expect(APPROVE_PATH.test('/entity/DFL/1.0.001/Invoice/Approve')).toBe(true);
    expect(APPROVE_PATH.test('/entity/DFL/1.0.001/Invoice/ARInvApprove')).toBe(true);
    expect(APPROVE_PATH.test('/entity/DFL/1.0.001/Invoice/ReleaseInvoice')).toBe(false);
    expect(APPROVE_PATH.test('/entity/DFL/1.0.001/SalesInvoice/Approve')).toBe(false);
  });
});
