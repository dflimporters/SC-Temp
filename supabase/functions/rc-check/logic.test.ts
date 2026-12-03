// Run with: bun test supabase/functions/rc-check/logic.test.ts
// Most fixtures are REAL invoices and RCs from the marked-up scans Scott supplied on 2026-11-30.
import { describe, expect, test } from 'bun:test';
import { analyse, cleanReading, extractInvoiceRef, fullCounts, mergePageLines, mergeReadings, summarise, type Inputs, type InvLine, type PageLine, type RcLine, type Reading } from './logic.ts';

const L = (line_nbr: number, inventory_id: string, description: string, qty: number, unit_price: number): InvLine => ({ line_nbr, inventory_id, description, qty, unit_price });
const R = (line_nbr: number, inventory_id: string, qty: number, unit_price: number, free = false): RcLine => ({ line_nbr, inventory_id, description: null, qty, unit_price, free });
const pl = (position: number, o: Partial<PageLine> = {}): PageLine => ({ position, item_code: null, description: null, printed_qty: null, struck_through: false, ticked: false,
  handwritten_numbers: [], handwritten_text: null, handwritten_qty: null, confidence: 'high', mark_description: '', ...o });
const rd = (lines: PageLine[], o: Partial<Reading> = {}): Reading => ({ document_type: 'tax_invoice', invoice_number: '0', invoice_number_confidence: 'high', customer_name_on_page: null,
  reason_written: null, void_written: false, page_quality: { legible: 'good', problems: [] }, lines, handwritten_extra_lines: [], general_notes: [], ...o });
const mk = (o: { ref: string; rc: string; status?: string; total: number; tax: number; reason?: string; inv: InvLine[]; rcl: RcLine[]; reading: Reading | null; date?: string }): Inputs => ({
  rc: { nbr: o.rc, status: o.status ?? 'On Hold', order_date: '2026-11-27', description: o.ref, return_code: o.reason ?? null, order_total: o.total, tax_total: o.tax, customer_id: 'C1', customer_name: 'Test Customer' },
  rc_lines: o.rcl, invoice: { ref: o.ref, found: true, date: o.date ?? '2026-11-26', amount: 1_000_000, lines: o.inv },
  reading: o.reading ? { ...o.reading, invoice_number: o.ref } : null,
  context: { other_rcs: [], prior_credit_total: 0, prior_credit_refs: [], balance: 1_000_000, balance_snapshot: '2026-11-29', customer_rc_90d: 1, median_rc_90d: 1 },
});
const codes = (r: ReturnType<typeof analyse>) => r.flags.map(f => f.code);
const allCounted = (rcl: RcLine[]) => Object.fromEntries(rcl.map(l => [`l${l.line_nbr}`, l.qty]));

// ---------------------------------------------------------------- real invoices
// 1062866 / RC C092414: lines 2-8 crossed out (customer did not receive them), line 1 delivered. TWO scans of the same invoice.
const inv66 = [L(1, '10000002', "Ol' Timez Ginger Beer 500ml 24c/s", 44, 1969), L(2, '10003823', 'Covebay Hand Towel 100 Sheet - 20c/s', 50, 4747), L(3, '10003823', 'Covebay Hand Towel 100 Sheet - 20c/s', 5, 0),
  L(4, '10002400', 'Covebay 12oz Red Plastic Party Cup 20x50', 2, 6764), L(5, '10002401', 'Covebay 12oz Blue Plastic Party Cup 20x50', 2, 6764), L(6, '10002402', 'Covebay 12oz Yellow Plastic Party Cup 20x50', 2, 6764),
  L(7, '10000478', 'La Cosecha Fruit Rings 6/1.0kg', 5, 4631), L(8, '10003654', 'Soaka Mango Passion Drink 20x320ml', 5, 1389)];
const rc66 = [R(1, '10003823', 50, 4747), R(2, '10003823', 5, 0, true), R(3, '10002400', 2, 6764), R(4, '10002401', 2, 6764), R(5, '10002402', 2, 6764), R(6, '10000478', 5, 4631), R(7, '10003654', 5, 1389)];
const raw66 = (extra: any = {}) => {
  const line = (n: number, code: string, qty: number, o: any = {}) => ({ position: n, item_code: code, printed_qty: qty, struck_through: false, ticked: false, handwritten_numbers: [], confidence: 'high', mark_description: '', ...o });
  const page = (p: number) => [line(1, '10000002', 44, { page: p, ticked: true }), line(2, '10003823', 50, { page: p, struck_through: true, mark_description: 'crossed out' }), line(3, '10003823', 5, { page: p, struck_through: true, mark_description: 'crossed out' }),
    line(4, '10002400', 2, { page: p, struck_through: true }), line(5, '10002401', 2, { page: p, struck_through: true }), line(6, '10002402', 2, { page: p, struck_through: true }),
    line(7, '10000478', 5, { page: p, struck_through: true }), line(8, '10003654', 5, { page: p, struck_through: true })];
  return { invoice_number: '1062866', invoice_number_confidence: 'high', reason_written: 'Did not receive. See crown sheet. Short. Only line 1 landed', void_written: false,
    page_quality: { legible: 'good', problems: [] }, lines: [...page(1), ...page(2)], handwritten_extra_lines: [], general_notes: [], ...extra };
};
describe('1062866: two scans, lines 2-8 crossed out', () => {
  const base = () => mk({ ref: '1062866', rc: 'C092414', total: 354239.1, tax: 46205.1, reason: 'TRUCKER DNR ITEMS', inv: inv66, rcl: rc66, reading: cleanReading(raw66()) });
  test('the two scans merge into 8 lines', () => { expect(cleanReading(raw66()).lines.length).toBe(8); });
  test('partial return; credit lines match the RC exactly; clear once counted', () => {
    const r = analyse(base(), allCounted(rc66));
    expect(r.paper!.mode).toBe('partial');
    expect(r.lines.map(l => l.suggested_qty)).toEqual([50, 5, 2, 2, 2, 5, 5]);
    expect(codes(r)).toEqual(['FREE_ITEM']);
    expect(r.verdict).toBe('clear');
    expect(r.totals.credit_estimate).toBe(354239.1);
  });
  test('RC that also credits the delivered line 1 is flagged', () => {
    const i = base(); i.rc_lines = [R(0, '10000002', 44, 1969), ...rc66];
    const r = analyse(i, allCounted(i.rc_lines));
    expect(codes(r)).toContain('RC_LINE_NOT_MARKED');
    expect(r.verdict).toBe('review');
  });
  test('RC that leaves out a crossed-out line is flagged', () => {
    const i = base(); i.rc_lines = rc66.slice(0, 6);
    expect(codes(analyse(i, allCounted(i.rc_lines)))).toContain('PAPER_EXPECTS_NOT_ON_RC');
  });
  test('a mark seen only on page 2 still counts', () => {
    const raw = raw66(); raw.lines = [...raw.lines.slice(0, 8).map((l: any) => ({ ...l, struck_through: false })), ...raw.lines.slice(8)];
    expect(cleanReading(raw).lines.filter(l => l.struck_through).length).toBe(7);
  });
});

// 1062571 / RC C092418: line 1 crossed out ("Customer Refused"), line 2 kept.
describe('1062571: one crossed-out item', () => {
  const inv = [L(1, '10001841', "Ol' Timez Corned Beef 198g/7oz - 24c/s", 2, 7355.63), L(2, '10003623', 'Covebay 6" Clamshell 20x25 - (Hyplast)', 2, 14865.66)];
  const rcl = [R(1, '10001841', 2, 7355.63)];
  test('credit = crossed-out item only', () => {
    const i = mk({ ref: '1062571', rc: 'C092418', total: 16917.95, tax: 2206.69, inv, rcl, reading: rd([pl(1, { item_code: '10001841', printed_qty: 2, struck_through: true, mark_description: 'crossed out' }), pl(2, { item_code: '10003623', printed_qty: 2 })], { reason_written: 'Customer Refused' }) });
    const r = analyse(i, { l1: 2 });
    expect(r.paper!.mode).toBe('partial');
    expect(codes(r)).toEqual([]);
    expect(r.verdict).toBe('clear');
    expect(r.totals.credit_estimate).toBe(16917.95);
  });
});

// 1062632 / RC C092427: "-1" beside line 1 (customer kept 1 of 2 and returned 1). Ticks on the others mean delivered fine.
describe('1062632: "-1" and ticks', () => {
  const inv = [L(1, '10003955', 'Covebay 0.5oz Portion Cup With Attached Lid (40x50)', 2, 6500), L(2, '10002427', 'Domino Super Rollo Buy 5 Get 6 Promotion 8x6pk', 1, 4689.13),
    L(3, '10001842', "Ol' Timez Corned Beef 340g/12oz - 24c/s", 1, 8811.65), L(4, '10003862', 'Covebay Large Brooms + Sticks 12c/s - V9549', 2, 4690),
    L(5, '10003861', 'Covebay Medium Brooms + Sticks12c/s - V9539', 2, 4391), L(6, '10001335', 'Covebay 7oz Plastic Cup 50x50', 2, 5200)];
  const rcl = [R(1, '10003955', 1, 6500)];
  const ticks = (n: number[]) => n.map(x => pl(x, { item_code: inv[x - 1].inventory_id, printed_qty: inv[x - 1].qty, ticked: true }));
  const good = () => rd([pl(1, { item_code: '10003955', printed_qty: 2, handwritten_numbers: ['-1'], handwritten_qty: -1, mark_description: 'written -1' }), ...ticks([2, 3, 4, 5, 6])], { reason_written: 'wrong size' });
  test('credit is 1 case of line 1 only', () => {
    const r = analyse(mk({ ref: '1062632', rc: 'C092427', total: 7475, tax: 975, inv, rcl, reading: good() }), { l1: 1 });
    expect(r.paper!.mode).toBe('partial');
    expect(r.lines[0].expected_qty).toBe(1);
    expect(codes(r)).toEqual([]);
    expect(r.verdict).toBe('clear');
    expect(r.totals.credit_estimate).toBe(7475);
  });
  test('if the squiggle on line 2 were read as a strike, the RC would be flagged for review, not blocked', () => {
    const rdg = good(); rdg.lines[1] = { ...rdg.lines[1], ticked: false, struck_through: true, confidence: 'low', mark_description: 'crossed out?' };
    const r = analyse(mk({ ref: '1062632', rc: 'C092427', total: 7475, tax: 975, inv, rcl, reading: rdg }), { l1: 1 });
    expect(codes(r)).toContain('PAPER_EXPECTS_NOT_ON_RC');
    expect(r.verdict).toBe('review');
  });
});

// 1062633 / RC C092413: 100 struck, "47" written, "Void ... customer only received 47 ... wanted the full amount". Credit all 100.
describe('1062633: void with 47 written beside 100', () => {
  const inv = [L(1, '10003583', 'Nissin Cup Noodles - Chicken (64g) - 12pk', 100, 1131)];
  const rcl = [R(1, '10003583', 100, 1131)];
  test('void wins over the struck line and the 47', () => {
    const rdg = rd([pl(1, { item_code: '10003583', printed_qty: 100, struck_through: true, handwritten_numbers: ['47'], handwritten_qty: 47, mark_description: '100 struck, 47 written' })],
      { void_written: true, reason_written: 'Customer only received 47. It was returned because they wanted the full amount.' });
    const r = analyse(mk({ ref: '1062633', rc: 'C092413', total: 130065, tax: 16965, inv, rcl, reading: rdg }), { l1: 100 });
    expect(r.paper!.mode).toBe('void');
    expect(r.lines[0].suggested_qty).toBe(100);
    expect(codes(r)).toEqual([]);
    expect(r.verdict).toBe('clear');
    expect(r.extras.some(e => e.text.includes('47'))).toBe(true);
  });
});

// 1062244 / RC C092442: every line ticked (delivery fine) BUT the note says it must go on another load -> whole invoice.
describe('1062244: ticks plus a note', () => {
  const inv = [L(1, '10001218', 'Bingo Hand Towel (24x1)', 5, 4931), L(2, '10001223', 'Domino Toilet Paper 24/1 (Super Rollo) Blue', 5, 2601.26), L(3, '10001841', "Ol' Timez Corned Beef 198g/7oz - 24c/s", 1, 7073),
    L(4, '10000337', 'Covebay 6mm Wrapped Paper Straw 30x100', 1, 6653.49), L(5, '10003827', 'Soaka Fruit Punch Drink 12x500ml', 1, 1144), L(6, '10003828', 'Soaka Pink Grapefruit Drink 12x500ml', 1, 1144)];
  const rcl = inv.map((l, i) => R(i + 1, l.inventory_id, l.qty, l.unit_price!));
  test('note wins; ticks are noted, not flagged', () => {
    const rdg = rd(inv.map(l => pl(l.line_nbr, { item_code: l.inventory_id, printed_qty: l.qty, ticked: true })), { reason_written: 'To be added to another load. Late arrival' });
    const r = analyse(mk({ ref: '1062244', rc: 'C092442', total: 61727.16, tax: 8051.37, inv, rcl, reading: rdg }), allCounted(rcl));
    expect(r.paper!.mode).toBe('void');
    expect(codes(r)).toEqual(['TICKS_WITH_NOTE']);
    expect(r.verdict).toBe('clear');
  });
  test('ticks and NO note and nothing crossed out -> the paper shows no return', () => {
    const rdg = rd(inv.map(l => pl(l.line_nbr, { item_code: l.inventory_id, printed_qty: l.qty, ticked: true })));
    const r = analyse(mk({ ref: '1062244', rc: 'C092442', total: 61727.16, tax: 8051.37, inv, rcl, reading: rdg }), allCounted(rcl));
    expect(r.paper!.mode).toBe('none');
    expect(codes(r)).toContain('PAPER_SHOWS_NO_RETURN');
    expect(r.lines[0].suggested_qty).toBeNull();
  });
});

// 1061704 / RC C092444: promotion DELIVERY SLIP (no prices), "Did not receive".
describe('1061704: delivery slip', () => {
  test('no-price slip, whole thing returned, J$0', () => {
    const inv = [L(1, '10001977', 'Ecoliv 8oz Hot Paper Cup 40x25', 1, 0)];
    const rdg = rd([pl(1, { item_code: '10001977', printed_qty: 1 })], { document_type: 'delivery_slip', reason_written: 'Did not receive' });
    const r = analyse(mk({ ref: '1061704', rc: 'C092444', total: 0, tax: 0, inv, rcl: [R(1, '10001977', 1, 0, true)], reading: rdg }), { l1: 1 });
    expect(r.paper!.mode).toBe('void');
    expect(r.verdict).toBe('clear');
    expect(r.totals.credit_estimate).toBe(0);
  });
});

// 1062946 / RC C092446: "Overload" -> the whole invoice
describe('void: RC must cover every invoice line', () => {
  const inv = [L(1, '10000527', 'Friendly Flame Gel Cooking Fuel 2.5 hour', 5, 8912), L(2, '10000682', 'Rhino Ezee Garbage Bags Medium', 5, 6373.47), L(3, '10003987', 'La Cosecha Frosted Flakes 25x200g', 1, 4600)];
  const rdg = () => rd(inv.map(l => pl(l.line_nbr, { item_code: l.inventory_id, printed_qty: l.qty })), { reason_written: 'Overload' });
  test('full RC is clear', () => {
    const rcl = inv.map((l, i) => R(i + 1, l.inventory_id, l.qty, l.unit_price!));
    expect(analyse(mk({ ref: '1062946', rc: 'C092446', total: 100, tax: 13, inv, rcl, reading: rdg() }), allCounted(rcl)).verdict).toBe('clear');
  });
  test('RC missing a line is flagged', () => {
    const rcl = [R(1, '10000527', 5, 8912), R(2, '10000682', 5, 6373.47)];
    expect(codes(analyse(mk({ ref: '1062946', rc: 'C092446', total: 100, tax: 13, inv, rcl, reading: rdg() }), allCounted(rcl)))).toContain('PAPER_EXPECTS_NOT_ON_RC');
  });
  test('RC credits fewer cases than the invoice on a void is flagged', () => {
    const rcl = [R(1, '10000527', 3, 8912), R(2, '10000682', 5, 6373.47), R(3, '10003987', 1, 4600)];
    expect(codes(analyse(mk({ ref: '1062946', rc: 'C092446', total: 100, tax: 13, inv, rcl, reading: rdg() }), allCounted(rcl)))).toContain('QTY_DIFFERS_FROM_PAPER');
  });
});

describe('reading cleanup', () => {
  test('negative numbers are kept; junk is dropped; defaults are safe', () => {
    const r = cleanReading({ lines: [{ position: 1, handwritten_qty: -1, handwritten_numbers: ['-1', null, 5] }, 'junk', null], document_type: 'weird', page_quality: {} });
    expect(r.lines[0].handwritten_qty).toBe(-1);
    expect(r.lines[0].handwritten_numbers).toEqual(['-1', '5']);
    expect(r.document_type).toBe('other');
    expect(r.page_quality.legible).toBe('poor');
    expect(r.void_written).toBe(false);
  });
  test('merge: ticks and strikes from either scan are kept; conflicting numbers lower the confidence', () => {
    const m = mergePageLines([pl(1, { item_code: 'A', ticked: true, handwritten_qty: -1 }), pl(1, { item_code: 'A', struck_through: true, handwritten_qty: -2 }), pl(2, { item_code: 'B' }), pl(2, { item_code: 'C' })]);
    expect(m.length).toBe(3);
    expect(m[0].ticked && m[0].struck_through).toBe(true);
    expect(m[0].confidence).toBe('low');
  });
});

// ---------------------------------------------------------------- core checks (original C092431 example)
const invA = [L(1, '10003356', 'Covebay 9" Plastic Plate 25x20 - P09', 10, 5283), L(2, '10001218', 'Bingo Hand Towel (24x1)', 25, 5522.98), L(3, '10001218', 'Bingo Hand Towel (24x1)', 4, 0)];
const baseA = (): Inputs => mk({ ref: '1062608', rc: 'C092431', total: 6351.43, tax: 828.45, reason: 'CUSTOMER CLOSED', inv: invA, rcl: [R(1, '10001218', 1, 5522.98)], reading: null });

describe('extractInvoiceRef', () => {
  test('plain and with trailing note', () => {
    expect(extractInvoiceRef('1062608')).toBe('1062608');
    expect(extractInvoiceRef('1061677 - late arrival')).toBe('1061677');
    expect(extractInvoiceRef('late 1061677')).toBeNull();
    expect(extractInvoiceRef(null)).toBeNull();
  });
});
describe('credit follows the count', () => {
  test('not counted yet -> review', () => { const r = analyse(baseA(), {}); expect(r.needs_counts).toBe(true); expect(r.verdict).toBe('review'); });
  test('short: credit = counted, flagged', () => {
    const i = baseA(); i.rc_lines![0].qty = 2; i.rc!.order_total = 12702.86; i.rc!.tax_total = 1656.9;
    const r = analyse(i, { l1: 1 });
    expect(codes(r)).toContain('SHORT'); expect(r.verdict).toBe('blocked'); expect(r.flags.find(f => f.code === 'SHORT')!.level).toBe('block'); expect(r.lines[0].credit_qty).toBe(1); expect(r.totals.credit_estimate).toBe(6351.43);
  });
  test('over: blocked, and the credit is still capped at the RC qty', () => { const r = analyse(baseA(), { l1: 3 }); expect(codes(r)).toContain('OVER'); expect(r.verdict).toBe('blocked'); expect(r.lines[0].credit_qty).toBe(1); expect(r.totals.credit_estimate).toBe(6351.43); });
  test('zero counted -> zero credit, and blocked until the RC is corrected', () => { const r = analyse(baseA(), { l1: 0 }); expect(r.verdict).toBe('blocked'); expect(r.lines[0].credit_qty).toBe(0); expect(r.totals.credit_estimate).toBe(0); });
});
describe('blocking checks', () => {
  test('RC returns more than invoiced', () => { const i = baseA(); i.rc_lines![0].qty = 26; const r = analyse(i, { l1: 26 }); expect(codes(r)).toContain('OVER_INVOICED'); expect(r.verdict).toBe('blocked'); });
  test('item not on invoice', () => { const i = baseA(); i.rc_lines![0].inventory_id = '99999999'; expect(codes(analyse(i, { l1: 1 }))).toContain('NOT_ON_INVOICE'); });
  test('free goods match only a free line', () => {
    const i = baseA(); i.rc_lines = [R(1, '10001218', 4, 0, true)];
    expect(codes(analyse(i, { l1: 4 }))).not.toContain('NOT_ON_INVOICE');
    i.rc_lines = [R(1, '10003356', 1, 0, true)];
    expect(codes(analyse(i, { l1: 1 }))).toContain('NOT_ON_INVOICE');
  });
  test('wrong invoice number on the photo: block when sure, review when not', () => {
    const i = baseA(); i.reading = { ...rd([]), invoice_number: '1062999' };
    expect(analyse(i, { l1: 1 }).verdict).toBe('blocked');
    i.reading = { ...rd([]), invoice_number: '1062999', invoice_number_confidence: 'low' };
    expect(analyse(i, { l1: 1 }).verdict).toBe('review');
  });
  test('RC completed / missing / invoice missing / no invoice number', () => {
    const i = baseA(); i.rc!.status = 'Completed'; expect(codes(analyse(i, { l1: 1 }))).toContain('RC_NOT_OPEN');
    const n = baseA(); n.rc = null; n.rc_lines = null; expect(codes(analyse(n))).toContain('NO_RC');
    const m = baseA(); m.invoice = { ref: '1062608', found: false, date: null, amount: null, lines: [] }; expect(codes(analyse(m, { l1: 1 }))).toContain('INVOICE_NOT_FOUND');
    const d = baseA(); d.rc!.description = 'customer rejected'; d.invoice = { ref: null, found: false, date: null, amount: null, lines: [] }; expect(codes(analyse(d, { l1: 1 }))).toContain('RC_NO_INVOICE');
  });
  test('RC with a blank description: matched through the photo when the invoice belongs to the same customer (review), otherwise blocked', () => {
    const same = baseA(); same.rc!.description = null; same.invoice = { ...same.invoice, customer_id: 'C1' };
    const r = analyse(same, { l1: 1 }); expect(codes(r)).toContain('RC_NO_INVOICE_IN_DESC'); expect(codes(r)).not.toContain('RC_NO_INVOICE'); expect(r.verdict).toBe('review');
    const other = baseA(); other.rc!.description = null; other.invoice = { ...other.invoice, customer_id: 'C2' };
    const b = analyse(other, { l1: 1 }); expect(codes(b)).toContain('RC_NO_INVOICE'); expect(b.verdict).toBe('blocked');
    const none = baseA(); none.rc!.description = null;     // invoice customer unknown
    expect(analyse(none, { l1: 1 }).verdict).toBe('blocked');
  });
});
describe('context checks', () => {
  test('duplicate RC, prior credit, old invoice, high value, pattern', () => {
    const i = baseA();
    i.context.other_rcs = [{ order_nbr: 'C092000', status: 'Completed', order_date: '2026-11-20', order_total: 100 }];
    i.context.prior_credit_total = 500; i.context.prior_credit_refs = ['C091111'];
    i.rc!.order_date = '2027-01-30'; i.rc!.order_total = 600_000; i.context.customer_rc_90d = 9; i.context.median_rc_90d = 2;
    const c = codes(analyse(i, { l1: 1 }));
    for (const k of ['DUPLICATE_RC', 'PRIOR_CREDIT', 'OLD_INVOICE', 'HIGH_VALUE', 'CUSTOMER_PATTERN']) expect(c).toContain(k);
  });
  test('invoice balance: paid / too low', () => {
    const i = baseA(); i.context.balance = null; expect(codes(analyse(i, { l1: 1 }))).toContain('INVOICE_NO_BALANCE');
    i.context.balance = 1000; expect(codes(analyse(i, { l1: 1 }))).toContain('BALANCE_LOW');
  });
  test('RC lines unavailable is flagged, not a crash', () => {
    const i = baseA(); i.rc_lines = null; i.rc_lines_error = 'timeout'; const r = analyse(i);
    expect(codes(r)).toContain('RC_LINES_UNAVAILABLE'); expect(r.verdict).toBe('review');
  });
  test('poor photo is flagged', () => { const i = baseA(); i.reading = { ...rd([], { page_quality: { legible: 'poor', problems: ['blurry'] } }), invoice_number: '1062608' }; expect(codes(analyse(i, { l1: 1 }))).toContain('PAGE_QUALITY'); });
});

// 1062975 / RC C092503: 50 cases printed, "49" circled beside it, "Damaged" written at the bottom. 49 kept, 1 returned.
describe('1062975: circled 49 beside 50 = 49 kept, credit 1', () => {
  const inv = [L(1, '10000678', 'Clean & White Bleach (475mlx24)', 50, 2400)];
  const circled = (o: Partial<PageLine> = {}) => rd([pl(1, { item_code: '10000678', printed_qty: 50, circled_qty: 49, handwritten_numbers: ['49'], mark_description: '49 circled', ...o })], { reason_written: 'Damaged' });
  test('RC credits 1: read as 1 credited, verdict clear (reason written but a line is marked, so not a whole-invoice void)', () => {
    const rcl = [R(1, '10000678', 1, 2400)];
    const r = analyse(mk({ ref: '1062975', rc: 'C092503', total: 2760, tax: 360, inv, rcl, reading: circled() }), { l1: 1 });
    expect(r.paper!.mode).toBe('partial');
    expect(r.lines[0].expected_qty).toBe(1);
    expect(r.lines[0].suggested_qty).toBe(1);
    expect(codes(r)).toEqual(['CIRCLED_KEPT']);
    expect(r.verdict).toBe('clear');
  });
  test('the same with the 50 also marked as struck through', () => {
    const rcl = [R(1, '10000678', 1, 2400)];
    const r = analyse(mk({ ref: '1062975', rc: 'C092503', total: 2760, tax: 360, inv, rcl, reading: circled({ struck_through: true }) }), { l1: 1 });
    expect(r.lines[0].expected_qty).toBe(1);
    expect(r.verdict).toBe('clear');
  });
  test('if the RC credits 49 (the circled number), it is flagged for review, not silently accepted', () => {
    const rcl = [R(1, '10000678', 49, 2400)];
    const r = analyse(mk({ ref: '1062975', rc: 'C092503', total: 135240, tax: 17640, inv, rcl, reading: circled() }), { l1: 49 });
    expect(codes(r)).toContain('CIRCLED_AMBIGUOUS');
    expect(r.verdict).toBe('review');
  });
  test('a circled number equal to the printed quantity means nothing was returned', () => {
    const rcl = [R(1, '10000678', 1, 2400)];
    const r = analyse(mk({ ref: '1062975', rc: 'C092503', total: 2760, tax: 360, inv, rcl, reading: { ...circled({ circled_qty: 50, handwritten_numbers: ['50'] }), reason_written: null } }), { l1: 1 });
    expect(r.paper!.mode).toBe('none');
    expect(codes(r)).toContain('PAPER_SHOWS_NO_RETURN');
  });
  test('void still wins over a circled number', () => {
    const rcl = [R(1, '10000678', 50, 2400)];
    const r = analyse(mk({ ref: '1062975', rc: 'C092503', total: 138000, tax: 18000, inv, rcl, reading: { ...circled(), void_written: true } }), { l1: 50 });
    expect(r.paper!.mode).toBe('void');
    expect(r.lines[0].expected_qty).toBe(50);
  });
  test('cleanReading keeps circled_qty and merges it across two scans', () => {
    const c = cleanReading({ lines: [{ position: 1, printed_qty: 50, struck_through: false, ticked: false, handwritten_numbers: [], confidence: 'high', mark_description: '', circled_qty: 49 }, { position: 1, printed_qty: 50, struck_through: false, ticked: false, handwritten_numbers: [], confidence: 'high', mark_description: '' }] });
    expect(c.lines[0].circled_qty).toBe(49);
  });
});

describe('batch helpers', () => {
  const inv = [L(1, '10000678', 'Clean & White Bleach (475mlx24)', 50, 2400)];
  const rcl = [R(1, '10000678', 1, 2400)];
  const reading = rd([pl(1, { item_code: '10000678', printed_qty: 50, circled_qty: 49, handwritten_numbers: ['49'] })], { reason_written: 'Damaged' });
  test('fullCounts uses the RC quantity for every line, so no count is needed and a clear check stays clear', () => {
    expect(fullCounts(rcl)).toEqual({ l1: 1 });
    const r = analyse(mk({ ref: '1062975', rc: 'C092503', total: 2760, tax: 360, inv, rcl, reading }), fullCounts(rcl));
    expect(r.needs_counts).toBe(false);
    expect(r.verdict).toBe('clear');
    expect(r.totals.credit_estimate).toBe(2760);
  });
  test('summarise leaves out info notes and gives line amounts with tax', () => {
    const r = analyse(mk({ ref: '1062975', rc: 'C092503', total: 2760, tax: 360, inv, rcl, reading }), fullCounts(rcl));
    const s = summarise(r);
    expect(s.issues).toEqual([]);
    expect(s.lines).toEqual([{ name: 'Clean & White Bleach (475mlx24)', qty: 1, of: 50, amount: 2760, free: false }]);
    expect(summarise(null).verdict).toBeNull();
  });
  test('mergeReadings joins two scans of one invoice: marks from either page count, reasons are joined', () => {
    const a = rd([pl(1, { item_code: 'A', printed_qty: 5 }), pl(2, { item_code: 'B', printed_qty: 5 })], { reason_written: 'Damaged' });
    const b = rd([pl(2, { item_code: 'B', printed_qty: 5, struck_through: true }), pl(3, { item_code: 'C', printed_qty: 2 })], { reason_written: 'Damaged', void_written: false });
    const m = mergeReadings(a, b);
    expect(m.lines.map(l => l.position)).toEqual([1, 2, 3]);
    expect(m.lines[1].struck_through).toBe(true);
    expect(m.reason_written).toBe('Damaged');
  });
});

// ---------------------------------------------------------------- RC scanned or searched without an invoice
describe('RC only (no invoice scanned)', () => {
  test('stays clear, with a quiet note that the RC quantities are used as they are', () => {
    const i = baseA(); const r = analyse(i, fullCounts(i.rc_lines));
    expect(r.flags.map(f => f.code)).toContain('RC_ONLY');
    expect(r.flags.find(f => f.code === 'RC_ONLY')!.level).toBe('info');
    expect(r.verdict).toBe('clear');
    expect(summarise(r).issues.map(x => x.code)).not.toContain('RC_ONLY');     // info flags are not shown as issues
  });
  test('an RC number read from paper with low confidence must be checked by a person', () => {
    const i = { ...baseA(), rc_scan: { confidence: 'medium' as const } }; const r = analyse(i, fullCounts(i.rc_lines));
    expect(r.verdict).toBe('review');
    expect(r.flags.find(f => f.code === 'RC_NUMBER_UNSURE')!.level).toBe('review');
  });
  test('a clearly read RC number is not flagged', () => {
    const i = { ...baseA(), rc_scan: { confidence: 'high' as const } }; const r = analyse(i, fullCounts(i.rc_lines));
    expect(r.flags.map(f => f.code)).not.toContain('RC_NUMBER_UNSURE'); expect(r.verdict).toBe('clear');
  });
  test('an RC that is not open is still blocked', () => {
    const i = { ...baseA(), rc: { ...baseA().rc!, status: 'Completed' } }; expect(analyse(i, fullCounts(i.rc_lines)).verdict).toBe('blocked');
  });
});
