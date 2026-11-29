// Run with: bun test supabase/functions/rc-check/logic.test.ts
import { describe, expect, test } from 'bun:test';
import { analyse, extractInvoiceRef, type Inputs, type PageLine, type Reading } from './logic.ts';

// Based on real data: invoice 1062608 and RC C092431 (Bingo Hand Towel, 1 CASE @ 5,522.98, 15% tax).
const invoiceLines = [
  { line_nbr: 1, inventory_id: '10003356', description: 'Covebay 9" Plastic Plate 25x20 - P09', qty: 10, unit_price: 5283 },
  { line_nbr: 2, inventory_id: '10001218', description: 'Bingo Hand Towel (24x1)', qty: 25, unit_price: 5522.98 },
  { line_nbr: 3, inventory_id: '10001218', description: 'Bingo Hand Towel (24x1)', qty: 4, unit_price: 0 },
];
const base = (): Inputs => ({
  rc: { nbr: 'C092431', status: 'On Hold', order_date: '2026-11-27', description: '1062608', return_code: 'CUSTOMER CLOSED',
        order_total: 6351.43, tax_total: 828.45, customer_id: 'C000001453', customer_name: 'EWS AFFORDABLE GROCERIES' },
  rc_lines: [{ line_nbr: 1, inventory_id: '10001218', description: 'Bingo Hand Towel (24x1)', qty: 1, uom: 'CASE', unit_price: 5522.98, free: false, invoice_nbr: '1062608' }],
  invoice: { ref: '1062608', found: true, date: '2026-11-26', amount: 200000, lines: invoiceLines },
  reading: null,
  context: { other_rcs: [], prior_credit_total: 0, prior_credit_refs: [], balance: 200000, balance_snapshot: '2026-11-29', customer_rc_90d: 1, median_rc_90d: 1 },
});
const pl = (o: Partial<PageLine>): PageLine => ({ position: 1, item_code: null, description: null, printed_qty: null, struck_through: false,
  handwritten_numbers: [], handwritten_text: null, handwritten_qty: null, confidence: 'high', mark_description: '', ...o });
const reading = (lines: PageLine[], o: Partial<Reading> = {}): Reading => ({ invoice_number: '1062608', invoice_number_confidence: 'high',
  customer_name_on_page: null, page_quality: { legible: 'good', problems: [] }, lines, handwritten_extra_lines: [], general_notes: [], ...o });
const codes = (r: ReturnType<typeof analyse>) => r.flags.map(f => f.code);

describe('extractInvoiceRef', () => {
  test('plain and with trailing note', () => {
    expect(extractInvoiceRef('1062608')).toBe('1062608');
    expect(extractInvoiceRef('1061677 - late arrival')).toBe('1061677');
    expect(extractInvoiceRef('late 1061677')).toBeNull();
    expect(extractInvoiceRef(null)).toBeNull();
  });
});

describe('clean return', () => {
  test('counted = RC, marked on paper -> clear, credit includes tax', () => {
    const inp = base();
    inp.reading = reading([pl({ position: 2, item_code: '10001218', printed_qty: 25, handwritten_qty: 1, mark_description: 'written 1' })]);
    const r = analyse(inp, { l1: 1 });
    expect(codes(r)).toEqual([]);
    expect(r.verdict).toBe('clear');
    expect(r.totals.credit_estimate).toBe(6351.43);   // 5522.98 * 1.15
    expect(r.lines[0].credit_qty).toBe(1);
  });
  test('not counted yet -> review, not clear', () => {
    const r = analyse(base(), {});
    expect(r.needs_counts).toBe(true);
    expect(r.verdict).toBe('review');
  });
});

describe('credit follows the count', () => {
  const two = () => { const i = base(); i.rc_lines![0].qty = 2; i.rc!.order_total = 12702.86; i.rc!.tax_total = 1656.9; return i; };
  test('short: credit = counted, flagged', () => {
    const r = analyse(two(), { l1: 1 });
    expect(codes(r)).toContain('SHORT');
    expect(r.lines[0].credit_qty).toBe(1);
    expect(r.totals.credit_estimate).toBe(6351.43);
    expect(r.verdict).toBe('review');
  });
  test('over: capped at RC qty, flagged', () => {
    const r = analyse(base(), { l1: 3 });
    expect(codes(r)).toContain('OVER');
    expect(r.lines[0].credit_qty).toBe(1);
    expect(r.totals.credit_estimate).toBe(6351.43);
  });
  test('zero counted -> zero credit', () => {
    const r = analyse(base(), { l1: 0 });
    expect(r.lines[0].credit_qty).toBe(0);
    expect(r.totals.credit_estimate).toBe(0);
  });
});

describe('blocking checks', () => {
  test('RC returns more than invoiced', () => {
    const i = base(); i.rc_lines![0].qty = 26;
    expect(codes(analyse(i, { l1: 26 }))).toContain('OVER_INVOICED');
    expect(analyse(i, { l1: 26 }).verdict).toBe('blocked');
  });
  test('item not on invoice', () => {
    const i = base(); i.rc_lines![0].inventory_id = '99999999';
    expect(codes(analyse(i, { l1: 1 }))).toContain('NOT_ON_INVOICE');
  });
  test('free goods return must match a free line; paid item returned as free is blocked', () => {
    const i = base(); i.rc_lines![0].free = true; i.rc_lines![0].unit_price = 0; i.rc_lines![0].qty = 4;
    const ok = analyse(i, { l1: 4 });
    expect(codes(ok)).toContain('FREE_ITEM');
    expect(codes(ok)).not.toContain('NOT_ON_INVOICE');
    i.rc_lines![0].inventory_id = '10003356'; i.rc_lines![0].qty = 1;
    expect(codes(analyse(i, { l1: 1 }))).toContain('NOT_ON_INVOICE');
  });
  test('wrong invoice number on the photo blocks when confident, reviews when not', () => {
    const i = base(); i.reading = reading([], { invoice_number: '1062999' });
    expect(analyse(i, { l1: 1 }).verdict).toBe('blocked');
    i.reading = reading([], { invoice_number: '1062999', invoice_number_confidence: 'low' });
    expect(analyse(i, { l1: 1 }).verdict).toBe('review');
  });
  test('RC already completed, no RC, invoice missing', () => {
    const i = base(); i.rc!.status = 'Completed';
    expect(codes(analyse(i, { l1: 1 }))).toContain('RC_NOT_OPEN');
    const n = base(); n.rc = null; n.rc_lines = null;
    expect(codes(analyse(n))).toContain('NO_RC');
    const m = base(); m.invoice = { ref: '1062608', found: false, date: null, amount: null, lines: [] };
    expect(codes(analyse(m, { l1: 1 }))).toContain('INVOICE_NOT_FOUND');
  });
  test('RC with no invoice number in its description', () => {
    const i = base(); i.rc!.description = 'customer rejected'; i.invoice = { ref: null, found: false, date: null, amount: null, lines: [] };
    expect(codes(analyse(i, { l1: 1 }))).toContain('RC_NO_INVOICE');
  });
});

describe('paper checks', () => {
  test('RC line with no mark on the paper is flagged (possible theft/error)', () => {
    const i = base(); i.reading = reading([pl({ position: 2, item_code: '10001218', printed_qty: 25 })]);
    expect(codes(analyse(i, { l1: 1 }))).toContain('NO_MARK_ON_PAGE');
  });
  test('paper quantity differs from RC', () => {
    const i = base(); i.reading = reading([pl({ position: 2, item_code: '10001218', printed_qty: 25, handwritten_qty: 3, mark_description: 'written 3' })]);
    expect(codes(analyse(i, { l1: 1 }))).toContain('QTY_DIFFERS_FROM_PAGE');
  });
  test('item marked on paper but missing from RC', () => {
    const i = base();
    i.reading = reading([
      pl({ position: 1, item_code: '10003356', printed_qty: 10, struck_through: true, mark_description: 'crossed out' }),
      pl({ position: 2, item_code: '10001218', printed_qty: 25, handwritten_qty: 1, mark_description: 'written 1' }),
    ]);
    const r = analyse(i, { l1: 1 });
    expect(codes(r)).toContain('ITEM_ON_PAGE_NOT_ON_RC');
    expect(r.extras.length).toBe(1);
  });
  test('printed quantity differs from system, and description fallback matches', () => {
    const i = base();
    i.reading = reading([pl({ position: 2, item_code: null, description: 'Bingo Hand Towel (24x1)', printed_qty: 52, handwritten_qty: 1, mark_description: 'written 1' })]);
    const r = analyse(i, { l1: 1 });
    expect(codes(r)).toContain('PRINTED_QTY_MISMATCH');
    expect(codes(r)).not.toContain('NO_MARK_ON_PAGE');
  });
  test('same item twice (paid + free) maps to the right invoice line', () => {
    const i = base();
    i.reading = reading([
      pl({ position: 2, item_code: '10001218', printed_qty: 25, handwritten_qty: 1, mark_description: 'written 1' }),
      pl({ position: 3, item_code: '10001218', printed_qty: 4 }),
    ]);
    const r = analyse(i, { l1: 1 });
    expect(codes(r)).toEqual([]);
    expect(r.lines[0].page.handwritten_qty).toBe(1);
  });
  test('poor photo is flagged', () => {
    const i = base(); i.reading = reading([], { page_quality: { legible: 'poor', problems: ['blurry'] } });
    expect(codes(analyse(i, { l1: 1 }))).toContain('PAGE_QUALITY');
  });
});

describe('context checks', () => {
  test('duplicate RC, prior credit, old invoice, high value, pattern', () => {
    const i = base();
    i.context.other_rcs = [{ order_nbr: 'C092000', status: 'Completed', order_date: '2026-11-20', order_total: 100 }];
    i.context.prior_credit_total = 500; i.context.prior_credit_refs = ['C091111'];
    i.rc!.order_date = '2027-01-30'; i.rc!.order_total = 600_000;
    i.context.customer_rc_90d = 9; i.context.median_rc_90d = 2;
    const c = codes(analyse(i, { l1: 1 }));
    for (const k of ['DUPLICATE_RC', 'PRIOR_CREDIT', 'OLD_INVOICE', 'HIGH_VALUE', 'CUSTOMER_PATTERN']) expect(c).toContain(k);
  });
  test('invoice balance: paid / too low', () => {
    const i = base(); i.context.balance = null;
    expect(codes(analyse(i, { l1: 1 }))).toContain('INVOICE_NO_BALANCE');
    i.context.balance = 1000;
    expect(codes(analyse(i, { l1: 1 }))).toContain('BALANCE_LOW');
  });
  test('RC lines unavailable is flagged, not a crash', () => {
    const i = base(); i.rc_lines = null; i.rc_lines_error = 'timeout';
    const r = analyse(i);
    expect(codes(r)).toContain('RC_LINES_UNAVAILABLE');
    expect(r.verdict).toBe('review');
  });
});
