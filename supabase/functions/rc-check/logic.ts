// rc-check / logic.ts
// Pure comparison logic for the RC (Return for Credit) check. No network, no database:
// everything it needs is passed in, so it can be tested on its own (logic.test.ts).
//
// Credit rule (agreed with Scott, 2026-11-29): credit follows what was COUNTED.
//   short  -> credit what was counted, flag the shortfall
//   over   -> credit only up to the RC quantity, flag the extras
//   struck -> no credit for a line nobody counted

export type RcLine = {
  line_nbr: number; inventory_id: string; description?: string | null;
  qty: number; uom?: string | null; unit_price: number | null; free: boolean; invoice_nbr?: string | null;
};
export type InvLine = { line_nbr: number; inventory_id: string; description: string | null; qty: number; unit_price: number | null };
export type PageLine = {
  position: number; item_code: string | null; description: string | null;
  printed_qty: number | null; printed_uom?: string | null;
  struck_through: boolean; handwritten_numbers: string[]; handwritten_text: string | null; handwritten_qty: number | null;
  confidence: 'high' | 'medium' | 'low'; mark_description: string;
};
export type Reading = {
  invoice_number: string | null; invoice_number_confidence: 'high' | 'medium' | 'low';
  customer_name_on_page: string | null;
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
  invoice: { ref: string | null; found: boolean; date: string | null; amount: number | null; lines: InvLine[] };
  reading: Reading | null;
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
  page: { marked: boolean; struck: boolean; handwritten_qty: number | null; marks: string[]; low_confidence: boolean };
  suggested_qty: number | null; counted_qty: number | null; credit_qty: number | null; flags: Flag[];
};
export type Result = {
  verdict: 'clear' | 'review' | 'blocked'; needs_counts: boolean; flags: Flag[]; lines: LineResult[];
  extras: { text: string }[]; totals: { rc_total: number | null; credit_estimate: number | null; tax_rate: number };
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

function hasMark(p: PageLine) {
  return p.struck_through || p.handwritten_qty != null || p.handwritten_numbers.length > 0 || !!(p.handwritten_text && p.handwritten_text.trim());
}

// Which invoice line does each photographed line belong to? code+qty, then code, then description.
function mapPage(page: PageLine[], inv: InvLine[]) {
  const used = new Set<number>();
  const map = new Map<number, InvLine | null>();
  const take = (pi: PageLine, pred: (l: InvLine) => boolean) => {
    const hit = inv.find(l => !used.has(l.line_nbr) && pred(l));
    if (hit) { used.add(hit.line_nbr); map.set(pi.position, hit); }
    return !!hit;
  };
  const left = page.filter(p => true);
  for (const p of left) if (p.item_code && p.printed_qty != null) take(p, l => normCode(l.inventory_id) === normCode(p.item_code) && l.qty === p.printed_qty);
  for (const p of left) if (!map.has(p.position) && p.item_code) take(p, l => normCode(l.inventory_id) === normCode(p.item_code));
  for (const p of left) if (!map.has(p.position) && p.description) {
    const d = normText(p.description);
    if (d.length >= 6) take(p, l => { const t = normText(l.description); return !!t && (t === d || t.includes(d) || d.includes(t)); });
  }
  for (const p of left) if (!map.has(p.position)) map.set(p.position, null);
  return map;
}

// Invoice lines for an item, split into paid lines and free-goods lines (price 0).
function group(inv: InvLine[], code: string, free: boolean) {
  return inv.filter(l => normCode(l.inventory_id) === normCode(code) && (free ? (l.unit_price ?? 0) === 0 : (l.unit_price ?? 1) > 0));
}

export function analyse(inp: Inputs, counts: Record<string, number> = {}): Result {
  const flags: Flag[] = [];
  const add = (f: Flag) => flags.push(f);
  const { rc, rc_lines, invoice, reading, context } = inp;
  const rcRef = extractInvoiceRef(rc?.description);
  const ref = rcRef ?? invoice.ref;

  // ---- header-level checks ----
  if (!rc) add({ code: 'NO_RC', level: 'block', text: ref ? `No RC found for invoice ${ref}. Make sure the RC has been entered.` : 'No RC could be matched to this photo.' });
  if (rc && !OPEN_STATUSES.includes(rc.status ?? '')) add({ code: 'RC_NOT_OPEN', level: 'block', text: `RC ${rc.nbr} is ${rc.status ?? 'in an unknown status'}, so it is not waiting to be processed.` });
  if (rc && !rcRef) add({ code: 'RC_NO_INVOICE', level: 'block', text: `RC ${rc.nbr} has no invoice number in its description, so it cannot be matched to an invoice.` });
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

  // ---- line-level checks ----
  const lines: LineResult[] = [];
  const taxRate = rc?.order_total && rc.tax_total != null && rc.order_total - rc.tax_total > 0 ? rc.tax_total / (rc.order_total - rc.tax_total) : 0;
  const page = reading?.lines ?? [];
  const pageMap = reading ? mapPage(page, invoice.lines) : new Map<number, InvLine | null>();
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
    const pls = reading ? page.filter(p => { const m = pageMap.get(p.position); return !!m && grp.some(g => g.line_nbr === m.line_nbr); }) : [];
    const marked = pls.filter(hasMark);
    const hq = marked.filter(p => p.handwritten_qty != null);
    const pageQty = hq.length ? hq.reduce((s, p) => s + (p.handwritten_qty as number), 0) : null;
    const lowConf = marked.some(p => p.confidence === 'low');
    if (reading) {
      if (pls.length === 0) lflag({ code: 'NOT_ON_PAGE', level: 'review', text: `${name}: this item could not be found on the photographed invoice.` });
      else if (marked.length === 0) lflag({ code: 'NO_MARK_ON_PAGE', level: 'review', text: `${name}: the RC returns this item but the paper invoice has no marking on it.` });
      if (pageQty != null && pageQty !== l.qty) lflag({ code: 'QTY_DIFFERS_FROM_PAGE', level: 'review', text: `${name}: the paper shows ${fmt(pageQty)} but the RC says ${fmt(l.qty)}.` });
      if (lowConf) lflag({ code: 'LOW_CONFIDENCE', level: 'review', text: `${name}: the handwriting on this line was hard to read. Check it against the photo.` });
    }

    const counted = counts[key] !== undefined && counts[key] !== null && !Number.isNaN(Number(counts[key])) ? Number(counts[key]) : null;
    let creditQty: number | null = null;
    if (counted === null) allCounted = false;
    else {
      creditQty = Math.min(counted, l.qty);
      if (counted < l.qty) lflag({ code: 'SHORT', level: 'review', text: `${name}: counted ${fmt(counted)} of ${fmt(l.qty)}. Credit follows the count (short ${fmt(l.qty - counted)}).` });
      if (counted > l.qty) lflag({ code: 'OVER', level: 'review', text: `${name}: counted ${fmt(counted)} but the RC only has ${fmt(l.qty)}. Credit is capped at the RC quantity (${fmt(counted - l.qty)} extra).` });
      credit += creditQty * (l.unit_price ?? 0) * (1 + taxRate);
    }
    lf.forEach(f => flags.push(f));
    lines.push({
      key, line_nbr: l.line_nbr, inventory_id: l.inventory_id, description: name, free: l.free,
      rc_qty: l.qty, rc_unit_price: l.unit_price, invoiced_qty: invoicedQty, invoiced_price: invoicedPrice,
      page: { marked: marked.length > 0, struck: marked.some(p => p.struck_through), handwritten_qty: pageQty,
              marks: marked.map(p => p.mark_description).filter(Boolean), low_confidence: lowConf },
      suggested_qty: pageQty, counted_qty: counted, credit_qty: creditQty, flags: lf,
    });
  }

  // ---- things on the photo the RC doesn't cover ----
  const extras: { text: string }[] = [];
  if (reading && rc_lines) {
    for (const p of page.filter(hasMark)) {
      const m = pageMap.get(p.position);
      const label = p.description || p.item_code || `line ${p.position}`;
      if (m && claimedInvLines.has(m.line_nbr)) continue;
      const t = m
        ? `${label} is marked on the paper (${p.mark_description || 'marked'}) but is not on the RC.`
        : `A marked line on the paper (${label}: ${p.mark_description || 'marked'}) could not be matched to the invoice or the RC.`;
      extras.push({ text: t });
      add({ code: 'ITEM_ON_PAGE_NOT_ON_RC', level: 'review', text: t });
    }
    for (const e of reading.handwritten_extra_lines) {
      const t = `Handwritten on the paper but not on the invoice: ${[e.qty != null ? fmt(e.qty) : null, e.description, e.text].filter(Boolean).join(' ')}.`;
      extras.push({ text: t }); add({ code: 'HANDWRITTEN_EXTRA', level: 'review', text: t });
    }
    for (const g of reading.general_notes) extras.push({ text: `Note on the paper: ${g}` });
  }

  // printed quantity on the photo vs the system (tamper / misread check)
  if (reading) for (const p of page) {
    const m = pageMap.get(p.position);
    if (m && p.printed_qty != null && p.printed_qty !== m.qty)
      add({ code: 'PRINTED_QTY_MISMATCH', level: 'review', text: `${m.description ?? m.inventory_id}: the photo shows a printed quantity of ${fmt(p.printed_qty)} but the system invoice says ${fmt(m.qty)}.` });
  }

  // ---- balance check: can the credit be applied to the invoice? ----
  const estimate = rc_lines ? (allCounted ? round2(credit) : null) : null;
  const toCompare = estimate ?? rc?.order_total ?? null;
  if (ref && invoice.found && toCompare != null) {
    if (context.balance == null) add({ code: 'INVOICE_NO_BALANCE', level: 'review', text: `Invoice ${ref} shows no open balance in the latest AR snapshot${context.balance_snapshot ? ' (' + context.balance_snapshot + ')' : ''}. It may already be paid, so the credit would stay as unapplied credit.` });
    else if (context.balance + 0.005 < toCompare) add({ code: 'BALANCE_LOW', level: 'review', text: `Invoice ${ref} has J$${fmt(context.balance)} outstanding, less than the credit of J$${fmt(toCompare)}. The rest would stay as unapplied credit.` });
  }

  const blocked = flags.some(f => f.level === 'block');
  const review = flags.some(f => f.level === 'review');
  const needsCounts = !allCounted;
  return {
    verdict: blocked ? 'blocked' : (review || needsCounts ? 'review' : 'clear'),
    needs_counts: needsCounts, flags, lines, extras,
    totals: { rc_total: rc?.order_total ?? null, credit_estimate: estimate, tax_rate: round2(taxRate * 1000) / 1000 },
  };
}
