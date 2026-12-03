// rc-check / logic.ts
// Pure comparison logic for the RC (Return for Credit) check. No network, no database:
// everything it needs is passed in, so it can be tested on its own (logic.test.ts).
//
// Rules (agreed with Scott, 2026-11-30):
//   Credit follows what was COUNTED, and the count must equal the RC quantity: a short or over count is a hard block
//   (the RC is corrected in Acumatica first, as the person entering it would do before saving).
//   Reading the marked-up paper:
//     * a crossed-out line            -> that line is returned (credit the whole line)
//     * a written "-n" beside a line  -> credit n of that line
//     * "Void" written, OR a written reason with nothing crossed out -> the WHOLE invoice is returned
//     * ticks / dashes beside lines, and the tick top-right -> delivered fine; ignored for credit
//     * a written positive number (e.g. 47 beside a struck 100) is information only
//     * a number CIRCLED by hand beside a line (e.g. 49 circled by a crossed-out 50) is the quantity the customer KEPT: credit = invoiced - circled.
//       Most of the time that is what a circle means, so the RC is the tiebreaker: if the RC credits the circled number itself, it is flagged for review.
//     * the wording of the reason is free text; it is shown next to the RC's reason code, never flagged

export type RcLine = {
  line_nbr: number; inventory_id: string; description?: string | null;
  qty: number; uom?: string | null; unit_price: number | null; free: boolean; invoice_nbr?: string | null;
};
export type InvLine = { line_nbr: number; inventory_id: string; description: string | null; qty: number; unit_price: number | null };
export type PageLine = {
  position: number;                       // the printed line number (NO. column) when readable
  page?: number | null;
  item_code: string | null; description: string | null;
  printed_qty: number | null; printed_uom?: string | null;
  struck_through: boolean;                // line visibly crossed out
  ticked?: boolean;                       // a tick / check / dash beside the line (delivered fine)
  handwritten_numbers: string[]; handwritten_text: string | null;
  handwritten_qty: number | null;         // sign preserved: "-1" is -1
  circled_qty?: number | null;            // a number circled by hand beside the line = the quantity kept
  confidence: 'high' | 'medium' | 'low'; mark_description: string;
};
export type Reading = {
  document_type?: 'tax_invoice' | 'delivery_slip' | 'other';
  invoice_number: string | null; invoice_number_confidence: 'high' | 'medium' | 'low';
  customer_name_on_page: string | null;
  reason_written?: string | null;         // the reason staff wrote on the page, verbatim
  void_written?: boolean;                 // the word "void" is written as an instruction
  page_quality: { legible: 'good' | 'fair' | 'poor'; problems: string[] };
  lines: PageLine[];
  handwritten_extra_lines: { description: string | null; qty: number | null; text: string | null }[];
  general_notes: string[];
};
export type RcHeader = {
  nbr: string; status: string | null; order_date: string | null; description: string | null; return_code: string | null;
  order_total: number | null; tax_total: number | null; customer_id: string | null; customer_name: string | null;
};
export type Inputs = {
  rc: RcHeader | null;
  rc_lines: RcLine[] | null;            // null = could not be read from Acumatica
  rc_lines_error?: string | null;
  invoice: { ref: string | null; found: boolean; date: string | null; amount: number | null; lines: InvLine[]; customer_id?: string | null };
  reading: Reading | null;
  rc_scan?: { confidence: 'high' | 'medium' | 'low' } | null;   // set when the RC was found by scanning the RC paper itself (no invoice scanned)
  context: {
    other_rcs: { order_nbr: string; status: string | null; order_date: string | null; order_total: number | null }[];
    prior_credit_total: number; prior_credit_refs: string[];
    balance: number | null; balance_snapshot: string | null;
    customer_rc_90d: number; median_rc_90d: number;
  };
};
export type Flag = { code: string; level: 'block' | 'review' | 'info'; text: string; line?: string };
export type LineResult = {
  key: string; line_nbr: number; inventory_id: string; description: string | null; free: boolean;
  rc_qty: number; rc_unit_price: number | null; invoiced_qty: number; invoiced_price: number | null;
  page: { returned: boolean; struck: boolean; ticked: boolean; handwritten_qty: number | null; circled_qty?: number | null; marks: string[]; low_confidence: boolean };
  expected_qty: number | null;            // what the paper says should be credited for this item
  suggested_qty: number | null;           // pre-fill for the count (= expected_qty when the paper is clear)
  counted_qty: number | null; credit_qty: number | null; flags: Flag[];
};
export type Paper = { mode: 'void' | 'partial' | 'none' | 'unreadable'; reason: string | null; void_written: boolean; ticks: number; document_type: string | null };
export type Result = {
  verdict: 'clear' | 'review' | 'blocked'; needs_counts: boolean; flags: Flag[]; lines: LineResult[];
  extras: { text: string }[]; paper: Paper | null;
  totals: { rc_total: number | null; credit_estimate: number | null; tax_rate: number };
};

export const CFG = { HIGH_VALUE: 500_000, OLD_DAYS: 30, PRICE_TOL: 0.01, MIN_PATTERN: 5, PATTERN_MULT: 3 };
const OPEN_STATUSES = ['On Hold', 'Pending Approval', 'Open'];

// "1061677 - late arrival" -> "1061677"
export function extractInvoiceRef(s: string | null | undefined): string | null {
  const m = /^\s*(\d{5,8})\b/.exec(s ?? '');
  return m ? m[1] : null;
}
const digits = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '');
const normCode = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, '').toUpperCase();
const normText = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------
// Cleaning what the reader (Claude) returned, and merging pages
// ---------------------------------------------------------------------------
const arr = <T>(x: unknown): T[] => (Array.isArray(x) ? x as T[] : []);
const str = (x: unknown, n = 300) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, n) : null);
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const conf = (x: unknown): 'high' | 'medium' | 'low' => (x === 'high' || x === 'medium' ? x : 'low');
const confRank = { high: 2, medium: 1, low: 0 } as const;

// Two scans of one invoice (a second copy, or page 2) are merged by printed line number: marks on any page count.
export function mergePageLines(lines: PageLine[]): PageLine[] {
  const out: PageLine[] = [];
  for (const l of lines) {
    const hit = out.find(o => o.position === l.position && (!o.item_code || !l.item_code || normCode(o.item_code) === normCode(l.item_code)));
    if (!hit) { out.push({ ...l, handwritten_numbers: [...l.handwritten_numbers] }); continue; }
    hit.struck_through = hit.struck_through || l.struck_through;
    hit.ticked = !!(hit.ticked || l.ticked);
    hit.item_code = hit.item_code ?? l.item_code; hit.description = hit.description ?? l.description;
    hit.printed_qty = hit.printed_qty ?? l.printed_qty; hit.printed_uom = hit.printed_uom ?? l.printed_uom;
    for (const n of l.handwritten_numbers) if (!hit.handwritten_numbers.includes(n)) hit.handwritten_numbers.push(n);
    if (l.handwritten_text && !(hit.handwritten_text ?? '').includes(l.handwritten_text)) hit.handwritten_text = [hit.handwritten_text, l.handwritten_text].filter(Boolean).join(' / ');
    if (hit.circled_qty == null) hit.circled_qty = l.circled_qty ?? null;
    if (hit.handwritten_qty == null) hit.handwritten_qty = l.handwritten_qty;
    else if (l.handwritten_qty != null && l.handwritten_qty !== hit.handwritten_qty) hit.confidence = 'low';
    if (confRank[l.confidence] < confRank[hit.confidence]) hit.confidence = l.confidence;
    if (l.mark_description && !hit.mark_description.includes(l.mark_description)) hit.mark_description = [hit.mark_description, l.mark_description].filter(Boolean).join('; ');
  }
  return out;
}

export function cleanReading(raw: any): Reading {
  const pq = raw?.page_quality ?? {};
  const dt = raw?.document_type;
  const lines = arr<any>(raw?.lines).slice(0, 150).map((l, i): PageLine => ({
    position: Number.isInteger(l?.position) && l.position > 0 ? l.position : i + 1,
    page: Number.isInteger(l?.page) ? l.page : null,
    item_code: str(l?.item_code, 40), description: str(l?.description, 160),
    printed_qty: num(l?.printed_qty), printed_uom: str(l?.printed_uom, 20),
    struck_through: l?.struck_through === true, ticked: l?.ticked === true,
    handwritten_numbers: arr<unknown>(l?.handwritten_numbers).map(x => (typeof x === 'string' || typeof x === 'number' ? str(String(x), 30) : null)).filter(Boolean) as string[],
    handwritten_text: str(l?.handwritten_text, 200), handwritten_qty: num(l?.handwritten_qty), circled_qty: num(l?.circled_qty),
    confidence: conf(l?.confidence), mark_description: str(l?.mark_description, 200) ?? '',
  }));
  return {
    document_type: dt === 'tax_invoice' || dt === 'delivery_slip' ? dt : 'other',
    invoice_number: str(raw?.invoice_number, 30),
    invoice_number_confidence: conf(raw?.invoice_number_confidence),
    customer_name_on_page: str(raw?.customer_name_on_page, 120),
    reason_written: str(raw?.reason_written, 300), void_written: raw?.void_written === true,
    page_quality: { legible: pq.legible === 'good' || pq.legible === 'fair' ? pq.legible : 'poor', problems: arr<string>(pq.problems).map(p => str(p, 80)).filter(Boolean) as string[] },
    lines: mergePageLines(lines),
    handwritten_extra_lines: arr<any>(raw?.handwritten_extra_lines).slice(0, 20).map(e => ({ description: str(e?.description, 160), qty: num(e?.qty), text: str(e?.text, 200) })),
    general_notes: arr<unknown>(raw?.general_notes).map(g => (typeof g === 'string' ? str(g, 200) : null)).filter(Boolean) as string[],
  };
}

// ---------------------------------------------------------------------------
// Matching and expectations
// ---------------------------------------------------------------------------
const returnQty = (p: PageLine): number | null => (p.handwritten_qty != null && p.handwritten_qty < 0 ? Math.abs(p.handwritten_qty) : null);
// A circled number smaller than the printed quantity: that many were kept, the rest came back.
const keptLess = (p: PageLine, invQty: number | null) => p.circled_qty != null && p.circled_qty >= 0 && (invQty ?? p.printed_qty) != null && p.circled_qty < (invQty ?? p.printed_qty as number);
const isReturnMark = (p: PageLine) => !!p.struck_through || returnQty(p) !== null || keptLess(p, null);

// Which invoice line does each photographed line belong to (keyed by index in `page`)?
function mapPage(page: PageLine[], inv: InvLine[]) {
  const used = new Set<number>();
  const map = new Map<number, InvLine | null>();
  const take = (i: number, pred: (l: InvLine) => boolean) => {
    const hit = inv.find(l => !used.has(l.line_nbr) && pred(l));
    if (hit) { used.add(hit.line_nbr); map.set(i, hit); }
  };
  page.forEach((p, i) => { if (p.item_code && p.printed_qty != null) take(i, l => normCode(l.inventory_id) === normCode(p.item_code) && l.qty === p.printed_qty); });
  page.forEach((p, i) => { if (!map.has(i) && p.item_code) take(i, l => normCode(l.inventory_id) === normCode(p.item_code)); });
  page.forEach((p, i) => {
    if (map.has(i) || !p.description) return;
    const d = normText(p.description);
    if (d.length >= 6) take(i, l => { const t = normText(l.description); return !!t && (t === d || t.includes(d) || d.includes(t)); });
  });
  page.forEach((_, i) => { if (!map.has(i)) map.set(i, null); });
  return map;
}

// Invoice lines for an item, split into paid lines and free-goods lines (price 0).
function group(inv: InvLine[], code: string, free: boolean) {
  return inv.filter(l => normCode(l.inventory_id) === normCode(code) && (free ? (l.unit_price ?? 0) === 0 : (l.unit_price ?? 1) > 0));
}

function paperExpectation(reading: Reading | null, inv: InvLine[], page: PageLine[], pageMap: Map<number, InvLine | null>) {
  if (!reading) return null;
  const reason = reading.reason_written?.trim() || null;
  const marked = page.filter(isReturnMark);
  const ticks = page.filter(p => p.ticked).length;
  const expected = new Map<number, number>();           // invoice line_nbr -> qty the paper says is credited
  const voidWritten = reading.void_written === true;
  let mode: Paper['mode'];
  if (!page.length && !voidWritten) mode = 'unreadable';
  else if (voidWritten || (marked.length === 0 && !!reason)) {
    mode = 'void';
    for (const l of inv) expected.set(l.line_nbr, l.qty);
  } else if (marked.length) {
    mode = 'partial';
    page.forEach((p, i) => {
      if (!isReturnMark(p)) return;
      const m = pageMap.get(i); if (!m) return;
      const q = keptLess(p, m.qty) ? m.qty - (p.circled_qty as number) : p.struck_through ? m.qty : Math.min(returnQty(p) as number, m.qty);
      expected.set(m.line_nbr, Math.max(expected.get(m.line_nbr) ?? 0, q));
    });
  } else mode = 'none';
  const paper: Paper = { mode, reason, void_written: voidWritten, ticks, document_type: reading.document_type ?? null };
  return { paper, expected };
}

// ---------------------------------------------------------------------------
export function analyse(inp: Inputs, counts: Record<string, number> = {}): Result {
  const flags: Flag[] = [];
  const add = (f: Flag) => flags.push(f);
  const { rc, rc_lines, invoice, reading, context } = inp;
  const rcRef = extractInvoiceRef(rc?.description);
  const ref = rcRef ?? invoice.ref;

  // ---- header-level checks ----
  if (!rc) add({ code: 'NO_RC', level: 'block', text: ref ? `No RC found for invoice ${ref}. Make sure the RC has been entered.` : 'No RC could be matched to this photo.' });
  if (rc && !OPEN_STATUSES.includes(rc.status ?? '')) add({ code: 'RC_NOT_OPEN', level: 'block', text: `RC ${rc.nbr} is ${rc.status ?? 'in an unknown status'}, so it is not waiting to be processed.` });
  if (rc && !rcRef) {
    // No invoice number in the RC description. If the invoice read from the photo exists and belongs to the same customer as the RC,
    // use it (but ask for a review); otherwise the RC cannot be matched to an invoice.
    const sameCustomer = !!invoice.ref && invoice.found && !!invoice.customer_id && invoice.customer_id === rc.customer_id;
    if (sameCustomer) add({ code: 'RC_NO_INVOICE_IN_DESC', level: 'review', text: `RC ${rc.nbr} has no invoice number in its description. It was matched to invoice ${invoice.ref} using the photo and the customer (${rc.customer_name ?? rc.customer_id}). Check the items and amounts, and add the invoice number to the RC description in Acumatica.` });
    else add({ code: 'RC_NO_INVOICE', level: 'block', text: `RC ${rc.nbr} has no invoice number in its description, so it cannot be matched to an invoice.` });
  }
  if (rc && !reading) add({ code: 'RC_ONLY', level: 'info', text: 'No invoice was scanned for this RC. The credit uses the RC quantities as they are.' });
  if (rc && inp.rc_scan && inp.rc_scan.confidence !== 'high') add({ code: 'RC_NUMBER_UNSURE', level: 'review', text: `The RC number on the paper was not clear. Check that this is the right RC (${rc.nbr}) before approving.` });
  if (ref && !invoice.found) add({ code: 'INVOICE_NOT_FOUND', level: 'block', text: `Invoice ${ref} was not found in the system.` });

  if (reading) {
    const pageRef = digits(reading.invoice_number);
    if (!reading.invoice_number) add({ code: 'PAGE_NO_INVOICE_NO', level: 'review', text: 'The invoice number could not be read from the photo.' });
    else if (ref && pageRef && pageRef !== ref)
      add({ code: 'INVOICE_MISMATCH', level: reading.invoice_number_confidence === 'high' ? 'block' : 'review',
            text: `The photo shows invoice ${reading.invoice_number} but the RC is for invoice ${ref}.` });
    if (reading.page_quality.legible === 'poor') add({ code: 'PAGE_QUALITY', level: 'review', text: `The photo is hard to read${reading.page_quality.problems.length ? ': ' + reading.page_quality.problems.join('; ') : ''}. Retake it if you can.` });
    else if (reading.page_quality.legible === 'fair' && reading.page_quality.problems.length) add({ code: 'PAGE_QUALITY', level: 'info', text: `Photo quality is only fair: ${reading.page_quality.problems.join('; ')}.` });
  }

  if (rc && rc_lines === null) add({ code: 'RC_LINES_UNAVAILABLE', level: 'review', text: `The RC lines could not be read from Acumatica${inp.rc_lines_error ? ' (' + inp.rc_lines_error + ')' : ''}, so the lines below are not compared.` });

  if (context.other_rcs.length)
    add({ code: 'DUPLICATE_RC', level: 'review', text: `${context.other_rcs.length > 1 ? 'Other RCs exist' : 'Another RC exists'} for invoice ${ref}: ` + context.other_rcs.map(o => `${o.order_nbr} (${o.status ?? '?'}${o.order_date ? ', ' + o.order_date : ''})`).join(', ') + '.' });
  if (context.prior_credit_total > 0)
    add({ code: 'PRIOR_CREDIT', level: 'review', text: `J$${fmt(context.prior_credit_total)} has already been credited against invoice ${ref} (${context.prior_credit_refs.join(', ')}).` });

  if (rc?.order_date && invoice.date) {
    const days = Math.round((Date.parse(rc.order_date) - Date.parse(invoice.date)) / 86_400_000);
    if (days > CFG.OLD_DAYS) add({ code: 'OLD_INVOICE', level: 'review', text: `This return is ${days} days after the invoice date (limit ${CFG.OLD_DAYS}).` });
  }
  if ((rc?.order_total ?? 0) >= CFG.HIGH_VALUE) add({ code: 'HIGH_VALUE', level: 'review', text: `High-value return: J$${fmt(rc!.order_total!)} (threshold J$${fmt(CFG.HIGH_VALUE)}).` });
  if (context.customer_rc_90d >= CFG.MIN_PATTERN && context.customer_rc_90d >= CFG.PATTERN_MULT * Math.max(1, context.median_rc_90d))
    add({ code: 'CUSTOMER_PATTERN', level: 'review', text: `${rc?.customer_name ?? 'This customer'} has ${context.customer_rc_90d} RCs in the last 90 days (typical customer: ${context.median_rc_90d}).` });

  // ---- what the paper says ----
  const page = reading?.lines ?? [];
  const pageMap = reading ? mapPage(page, invoice.lines) : new Map<number, InvLine | null>();
  const pe = paperExpectation(reading, invoice.lines, page, pageMap);
  const paper = pe?.paper ?? null;
  const expected = pe?.expected ?? new Map<number, number>();
  const paperKnown = paper?.mode === 'void' || paper?.mode === 'partial';

  if (paper?.mode === 'none' && rc)
    add({ code: 'PAPER_SHOWS_NO_RETURN', level: 'review', text: `Nothing on the paper shows a return: no crossed-out lines, no "void" and no written reason${paper.ticks ? ' (the lines are ticked as delivered)' : ''}.` });
  if (paper?.mode === 'void' && paper.ticks > 0 && paper.reason && !paper.void_written)
    add({ code: 'TICKS_WITH_NOTE', level: 'info', text: `The lines are ticked as delivered, but the note says "${paper.reason}". Treated as a full return because of the note.` });
  if (paper?.mode === 'unreadable') add({ code: 'PAPER_UNREADABLE', level: 'review', text: 'No invoice lines could be read from the photo, so the marks could not be compared.' });

  // ---- line-level checks ----
  const lines: LineResult[] = [];
  const taxRate = rc?.order_total && rc.tax_total != null && rc.order_total - rc.tax_total > 0 ? rc.tax_total / (rc.order_total - rc.tax_total) : 0;
  const claimedInvLines = new Set<number>();
  let allCounted = !!rc_lines && rc_lines.length > 0;
  let credit = 0;

  for (const l of rc_lines ?? []) {
    const key = `l${l.line_nbr}`;
    const lf: Flag[] = [];
    const lflag = (f: Omit<Flag, 'line'>) => lf.push({ ...f, line: key });
    const grp = group(invoice.lines, l.inventory_id, l.free);
    grp.forEach(g => claimedInvLines.add(g.line_nbr));
    const invoicedQty = grp.reduce((s, g) => s + g.qty, 0);
    const invoicedPrice = grp[0]?.unit_price ?? null;
    const name = l.description || grp[0]?.description || l.inventory_id;

    if (invoice.found && grp.length === 0) {
      const anyOfItem = group(invoice.lines, l.inventory_id, !l.free).length > 0;
      lflag({ code: 'NOT_ON_INVOICE', level: 'block', text: anyOfItem
        ? `${name}: this item is on invoice ${ref} only as ${l.free ? 'a paid' : 'a free'} line, not as ${l.free ? 'free goods' : 'a paid item'}.`
        : `${name}: this item was not on invoice ${ref}.` });
    } else if (invoice.found && l.qty > invoicedQty) {
      lflag({ code: 'OVER_INVOICED', level: 'block', text: `${name}: RC returns ${fmt(l.qty)} but only ${fmt(invoicedQty)} ${l.free ? 'free ' : ''}were invoiced.` });
    }
    if (!l.free && l.unit_price != null && invoicedPrice != null && Math.abs(l.unit_price - invoicedPrice) > CFG.PRICE_TOL)
      lflag({ code: 'PRICE_MISMATCH', level: 'review', text: `${name}: RC price J$${fmt(l.unit_price)} differs from invoice price J$${fmt(invoicedPrice)}.` });
    if (l.free) lflag({ code: 'FREE_ITEM', level: 'info', text: `${name}: this is free goods (no credit value).` });

    // what the photo shows for this item
    const pls = reading ? page.filter((_, i) => { const m = pageMap.get(i); return !!m && grp.some(g => g.line_nbr === m.line_nbr); }) : [];
    const retMarks = pls.filter(isReturnMark);
    const pageNeg = retMarks.filter(p => returnQty(p) !== null);
    const lowConf = pls.some(p => (isReturnMark(p) || !!p.handwritten_text || p.handwritten_numbers.length > 0) && p.confidence === 'low');
    const expectedQty = paperKnown ? grp.reduce((s, g) => s + (expected.get(g.line_nbr) ?? 0), 0) : null;

    if (reading && pls.length === 0 && page.length) lflag({ code: 'NOT_ON_PAGE', level: 'review', text: `${name}: this item could not be found on the photographed invoice.` });
    const circled = pls.find(p => keptLess(p, grp.reduce((s, g) => s + g.qty, 0)));
    if (expectedQty !== null && circled) {
      const c = circled.circled_qty as number;
      if (l.qty === expectedQty) lflag({ code: 'CIRCLED_KEPT', level: 'info', text: `${name}: ${fmt(c)} is circled by the ${fmt(invoicedQty)}, read as ${fmt(c)} kept, so ${fmt(expectedQty)} credited (matches the RC).` });
      else if (l.qty === c) lflag({ code: 'CIRCLED_AMBIGUOUS', level: 'review', text: `${name}: ${fmt(c)} is circled on the paper. I read that as ${fmt(c)} kept (so ${fmt(expectedQty)} credited), but the RC credits ${fmt(l.qty)}. If the circle meant "credit ${fmt(c)}", the RC is right. Check the photo.` });
    }
    if (expectedQty !== null) {
      if (circled && (l.qty === expectedQty || l.qty === (circled.circled_qty as number))) { /* explained by the circled-number flag above */ }
      else if (expectedQty === 0) lflag({ code: 'RC_LINE_NOT_MARKED', level: 'review', text: `${name}: the RC credits ${fmt(l.qty)} but the paper shows this item as kept (not crossed out).` });
      else if (expectedQty !== l.qty) lflag({ code: 'QTY_DIFFERS_FROM_PAPER', level: 'review', text: paper!.mode === 'void'
        ? `${name}: the paper shows the whole invoice returned (${fmt(expectedQty)}) but the RC credits ${fmt(l.qty)}.`
        : `${name}: the paper shows ${fmt(expectedQty)} credited but the RC says ${fmt(l.qty)}.` });
    }
    if (lowConf) lflag({ code: 'LOW_CONFIDENCE', level: 'review', text: `${name}: the marking on this line was hard to read. Check it against the photo.` });

    const counted = counts[key] !== undefined && counts[key] !== null && !Number.isNaN(Number(counts[key])) ? Number(counts[key]) : null;
    let creditQty: number | null = null;
    if (counted === null) allCounted = false;
    else {
      creditQty = Math.min(counted, l.qty);
      if (counted < l.qty) lflag({ code: 'SHORT', level: 'block', text: `${name}: counted ${fmt(counted)} but the RC says ${fmt(l.qty)} (short ${fmt(l.qty - counted)}). Correct the quantity on the RC in Acumatica to what was actually received, then tap "Re-read the RC from Acumatica".` });
      if (counted > l.qty) lflag({ code: 'OVER', level: 'block', text: `${name}: counted ${fmt(counted)} but the RC only has ${fmt(l.qty)} (${fmt(counted - l.qty)} extra). Correct the quantity on the RC in Acumatica to what was actually received, then tap "Re-read the RC from Acumatica".` });
      credit += creditQty * (l.unit_price ?? 0) * (1 + taxRate);
    }
    lf.forEach(f => flags.push(f));
    lines.push({
      key, line_nbr: l.line_nbr, inventory_id: l.inventory_id, description: name, free: l.free,
      rc_qty: l.qty, rc_unit_price: l.unit_price, invoiced_qty: invoicedQty, invoiced_price: invoicedPrice,
      page: { returned: retMarks.length > 0, struck: retMarks.some(p => p.struck_through), ticked: pls.some(p => p.ticked), circled_qty: pls.find(p => p.circled_qty != null)?.circled_qty ?? null,
              handwritten_qty: pageNeg.length ? pageNeg.reduce((s, p) => s + (returnQty(p) as number), 0) : null,
              marks: pls.filter(p => isReturnMark(p) || p.handwritten_numbers.length).map(p => p.mark_description).filter(Boolean), low_confidence: lowConf },
      expected_qty: expectedQty, suggested_qty: expectedQty, counted_qty: counted, credit_qty: creditQty, flags: lf,
    });
  }

  // ---- things the paper says that the RC doesn't cover ----
  const extras: { text: string }[] = [];
  if (reading && rc_lines) {
    if (paperKnown) {
      const missing = invoice.lines.filter(g => (expected.get(g.line_nbr) ?? 0) > 0 && !claimedInvLines.has(g.line_nbr));
      for (const g of missing) {
        const t = `${g.description ?? g.inventory_id}: the paper shows ${fmt(expected.get(g.line_nbr)!)} to be credited${(g.unit_price ?? 1) === 0 ? ' (free goods)' : ''}, but this item is not on the RC.`;
        extras.push({ text: t }); add({ code: 'PAPER_EXPECTS_NOT_ON_RC', level: 'review', text: t });
      }
    }
    page.forEach((p, i) => {
      if (pageMap.get(i) || !isReturnMark(p)) return;
      const t = `A marked line on the paper (${p.description || p.item_code || 'line ' + p.position}: ${p.mark_description || 'marked'}) could not be matched to the invoice.`;
      extras.push({ text: t }); add({ code: 'ITEM_ON_PAGE_NOT_ON_RC', level: 'review', text: t });
    });
    for (const e of reading.handwritten_extra_lines) {
      const t = `Handwritten on the paper but not on the invoice: ${[e.qty != null ? fmt(e.qty) : null, e.description, e.text].filter(Boolean).join(' ')}.`;
      extras.push({ text: t }); add({ code: 'HANDWRITTEN_EXTRA', level: 'review', text: t });
    }
    page.forEach(p => {
      if (p.handwritten_numbers.length && returnQty(p) === null && !keptLess(p, null))
        extras.push({ text: `Handwritten ${p.handwritten_numbers.join(', ')} beside ${p.description || p.item_code || 'line ' + p.position}. Not treated as a credit quantity.` });
    });
    for (const g of reading.general_notes) extras.push({ text: `Note on the paper: ${g}` });
  }

  // printed quantity on the photo vs the system (tamper / misread check)
  if (reading) page.forEach((p, i) => {
    const m = pageMap.get(i);
    if (m && p.printed_qty != null && p.printed_qty !== m.qty)
      add({ code: 'PRINTED_QTY_MISMATCH', level: 'review', text: `${m.description ?? m.inventory_id}: the photo shows a printed quantity of ${fmt(p.printed_qty)} but the system invoice says ${fmt(m.qty)}.` });
  });

  // ---- balance check: can the credit be applied to the invoice? ----
  const estimate = rc_lines ? (allCounted ? round2(credit) : null) : null;
  const toCompare = estimate ?? rc?.order_total ?? null;
  if (ref && invoice.found && toCompare != null && toCompare > 0) {
    if (context.balance == null) add({ code: 'INVOICE_NO_BALANCE', level: 'review', text: `Invoice ${ref} shows no open balance in the latest AR snapshot${context.balance_snapshot ? ' (' + context.balance_snapshot + ')' : ''}. It may already be paid, so the credit would stay as unapplied credit.` });
    else if (context.balance + 0.005 < toCompare) add({ code: 'BALANCE_LOW', level: 'review', text: `Invoice ${ref} has J$${fmt(context.balance)} outstanding, less than the credit of J$${fmt(toCompare)}. The rest would stay as unapplied credit.` });
  }

  const blocked = flags.some(f => f.level === 'block');
  const review = flags.some(f => f.level === 'review');
  const needsCounts = !allCounted;
  return {
    verdict: blocked ? 'blocked' : (review || needsCounts ? 'review' : 'clear'),
    needs_counts: needsCounts, flags, lines, extras, paper,
    totals: { rc_total: rc?.order_total ?? null, credit_estimate: estimate, tax_rate: round2(taxRate * 1000) / 1000 },
  };
}

// ---------------------------------------------------------------------------
// Batch helpers
// ---------------------------------------------------------------------------
// With no physical count step, the count is taken to be the RC quantity (the paper is checked against the RC by analyse()).
export const fullCounts = (rcl: RcLine[] | null | undefined): Record<string, number> =>
  Object.fromEntries((rcl ?? []).map(l => [`l${l.line_nbr}`, l.qty]));

// Two readings of the same invoice (a second page or copy, scanned separately) become one reading.
export function mergeReadings(a: Reading, b: Reading): Reading {
  const rank = { good: 2, fair: 1, poor: 0 } as const;
  const worst = rank[a.page_quality.legible] <= rank[b.page_quality.legible] ? a.page_quality : b.page_quality;
  const join = (x?: string | null, y?: string | null) => { const parts = [x, y].filter(Boolean) as string[]; return parts.length ? [...new Set(parts)].join(' / ') : null; };
  return {
    document_type: a.document_type ?? b.document_type,
    invoice_number: a.invoice_number ?? b.invoice_number,
    invoice_number_confidence: confRank[a.invoice_number_confidence] >= confRank[b.invoice_number_confidence] ? a.invoice_number_confidence : b.invoice_number_confidence,
    customer_name_on_page: a.customer_name_on_page ?? b.customer_name_on_page,
    reason_written: join(a.reason_written, b.reason_written),
    void_written: a.void_written === true || b.void_written === true,
    page_quality: { legible: worst.legible, problems: [...new Set([...a.page_quality.problems, ...b.page_quality.problems])] },
    lines: mergePageLines([...a.lines, ...b.lines].map(l => ({ ...l, handwritten_numbers: [...l.handwritten_numbers] }))),
    handwritten_extra_lines: [...a.handwritten_extra_lines, ...b.handwritten_extra_lines],
    general_notes: [...new Set([...a.general_notes, ...b.general_notes])],
  };
}

// What a person needs to see about one check: who, how much, and only the problems that matter (no "info" notes).
export type Summary = {
  verdict: Result['verdict'] | null; credit_estimate: number | null;
  lines: { name: string; qty: number; of: number; amount: number | null; free: boolean }[];
  issues: { level: 'block' | 'review'; text: string; code: string }[];
};
export function summarise(result: Result | null | undefined): Summary {
  if (!result) return { verdict: null, credit_estimate: null, lines: [], issues: [] };
  const rate = result.totals?.tax_rate ?? 0;
  return {
    verdict: result.verdict, credit_estimate: result.totals?.credit_estimate ?? null,
    lines: (result.lines ?? []).map(l => ({ name: l.description ?? l.inventory_id, qty: l.rc_qty, of: l.invoiced_qty, free: l.free, amount: l.rc_unit_price == null ? null : round2(l.rc_qty * l.rc_unit_price * (1 + rate)) })),
    issues: (result.flags ?? []).filter(f => f.level !== 'info').map(f => ({ level: f.level as 'block' | 'review', text: f.text, code: f.code })),
  };
}
