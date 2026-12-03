// pa-credits / pa.ts
// Price-adjustment credit memos: read an invoice, work out (original price - new price) x quantity for the lines the customer is
// being adjusted on, and build the credit memo (PRICE ADJUSTMENT item, product description copied into the line).
// Pure logic + Acumatica calls through the `Acu` interface from engine.ts, so it is tested against a simulator (pa.test.ts).
import { PA_ITEM, errText, isPriceAdjustmentCreate, type Acu } from './engine.ts';

const V = (o: any, k: string) => { const x = o?.[k]; if (x && typeof x === 'object') return 'value' in x && (x.value === null || typeof x.value !== 'object') ? x.value : null; return x ?? null; };
const q = encodeURIComponent;
const w = (v: unknown) => ({ value: v });
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const round4 = (n: number) => Math.round(n * 10000) / 10000;

export type InvLine = { lineNbr: number; inventoryId: string; description: string; qty: number; unitPrice: number; uom: string; amount: number; taxCategory: string | null };
export type Invoice = { id: string; ref: string; type: string; status: string; customerId: string; date: string | null; description: string; taxTotal: number; total: number; lines: InvLine[] };

export function mapInvoice(o: any): Invoice {
  const lines: InvLine[] = (Array.isArray(o?.Details) ? o.Details : []).map((d: any, i: number) => {
    const qty = Number(V(d, 'Qty') ?? 0), up = Number(V(d, 'UnitPrice') ?? 0);
    return {
      lineNbr: Number(V(d, 'LineNbr') ?? i + 1), inventoryId: String(V(d, 'InventoryID') ?? ''),
      description: typeof V(d, 'TransactionDescription') === 'string' ? String(V(d, 'TransactionDescription')).trim() : '',
      qty, unitPrice: up, uom: typeof V(d, 'UOM') === 'string' ? String(V(d, 'UOM')) : '',
      amount: Number(V(d, 'Amount') ?? V(d, 'ExtendedPrice') ?? qty * up), taxCategory: typeof V(d, 'TaxCategory') === 'string' && V(d, 'TaxCategory') ? String(V(d, 'TaxCategory')) : null,
    };
  });
  return {
    id: o?.id, ref: String(V(o, 'ReferenceNbr') ?? ''), type: String(V(o, 'Type') ?? ''), status: String(V(o, 'Status') ?? ''),
    customerId: String(V(o, 'Customer') ?? V(o, 'CustomerID') ?? ''), date: typeof V(o, 'Date') === 'string' ? String(V(o, 'Date')).slice(0, 10) : null,
    description: typeof V(o, 'Description') === 'string' ? String(V(o, 'Description')) : '', taxTotal: Number(V(o, 'TaxTotal') ?? 0), total: Number(V(o, 'Amount') ?? 0), lines,
  };
}

export async function readInvoice(acu: Acu, ref: string): Promise<Invoice | null> {
  const r = await acu.get(`/Invoice?$filter=${q(`Type eq 'Invoice' and ReferenceNbr eq '${ref.replace(/'/g, "''")}'`)}&$expand=Details&$top=1`);
  if (!r.ok) throw new Error(`could not read invoice ${ref} (${errText(r)})`);
  const o = Array.isArray(r.data) ? r.data[0] : null;
  return o ? mapInvoice(o) : null;
}

// Lines of an invoice that can be adjusted: real product lines with a quantity and a price (not freight/adjustment lines with nothing to adjust).
export const adjustable = (l: InvLine) => l.qty > 0 && l.unitPrice > 0;

export type Pick = { lineNbr: number; newPrice: number; qty: number };
export type Calc = { lineNbr: number; inventoryId: string; description: string; origPrice: number; newPrice: number; diff: number; qty: number; amount: number; taxCategory: string | null; taxRate: number; taxEst: number };
const NO_TAX = /exempt|zero|non.?tax|none|no.?tax/i;
export const GCT = 0.15;
export const taxRateFor = (cat: string | null) => cat && !NO_TAX.test(cat) ? GCT : 0;

// Works out each picked line. Throws a plain message the page can show if anything is wrong (nothing is ever rounded into a bigger credit).
export function calcPicks(inv: Invoice, picks: Pick[]): { lines: Calc[]; subtotal: number; taxEst: number; totalEst: number } {
  if (!picks.length) throw new Error('Pick at least one line to adjust.');
  const seen = new Set<number>(); const lines: Calc[] = [];
  for (const p of picks) {
    const l = inv.lines.find(x => x.lineNbr === p.lineNbr);
    if (!l) throw new Error(`Line ${p.lineNbr} is not on invoice ${inv.ref}.`);
    if (seen.has(p.lineNbr)) throw new Error(`Line ${p.lineNbr} is picked twice.`);
    seen.add(p.lineNbr);
    const name = l.description || l.inventoryId;
    if (!adjustable(l)) throw new Error(`Line ${l.lineNbr} (${name}) has no quantity and price to adjust.`);
    if (!Number.isFinite(p.newPrice) || p.newPrice < 0) throw new Error(`Enter the new price for ${name}.`);
    if (!(p.newPrice < l.unitPrice)) throw new Error(`The new price for ${name} (${p.newPrice}) must be lower than the price charged (${l.unitPrice}).`);
    if (!Number.isFinite(p.qty) || p.qty <= 0) throw new Error(`Enter a quantity for ${name}.`);
    if (p.qty > l.qty) throw new Error(`The quantity for ${name} (${p.qty}) is more than was invoiced (${l.qty}).`);
    const diff = round4(l.unitPrice - p.newPrice); const amount = round2(diff * p.qty); const rate = taxRateFor(l.taxCategory);
    lines.push({ lineNbr: l.lineNbr, inventoryId: l.inventoryId, description: l.description || l.inventoryId, origPrice: l.unitPrice, newPrice: p.newPrice, diff, qty: p.qty, amount, taxCategory: l.taxCategory, taxRate: rate, taxEst: round2(amount * rate) });
  }
  const subtotal = round2(lines.reduce((s, l) => s + l.amount, 0)), taxEst = round2(lines.reduce((s, l) => s + l.taxEst, 0));
  return { lines, subtotal, taxEst, totalEst: round2(subtotal + taxEst) };
}

export const memoDescription = (invRef: string) => `Price adjustment - Invoice ${invRef}`;

export function buildPayload(inv: Invoice, calc: Calc[]) {
  return {
    Type: w('Credit Memo'), Customer: w(inv.customerId), Description: w(memoDescription(inv.ref)), Hold: w(true),
    Details: calc.map(c => ({
      InventoryID: w(PA_ITEM), TransactionDescription: w(c.description), Qty: w(c.qty), UnitPrice: w(c.diff),
      ...(c.taxCategory ? { TaxCategory: w(c.taxCategory) } : {}),
    })),
  };
}

// Creates the credit memo on hold and reads it back to prove it is what was asked for. Returns its number.
export async function createMemo(acu: Acu, inv: Invoice, calc: Calc[]): Promise<{ ref: string; id: string; total: number; taxTotal: number; status: string }> {
  const body = buildPayload(inv, calc);
  if (!isPriceAdjustmentCreate(body)) throw new Error('internal check failed: the credit memo is not in the allowed shape');
  const r = await acu.put('/Invoice', body);
  if (!r.ok) throw new Error(`Acumatica would not create the credit memo (${errText(r)})`);
  const made = mapInvoice(r.data);
  if (!made.ref) throw new Error('Acumatica did not return a credit memo number, so nothing more was done. Check Acumatica for a new credit memo on this customer.');
  // read it back
  const back = await acu.get(`/Invoice?$filter=${q(`Type eq 'Credit Memo' and ReferenceNbr eq '${made.ref.replace(/'/g, "''")}'`)}&$expand=Details&$top=1`);
  const m = back.ok && Array.isArray(back.data) && back.data[0] ? mapInvoice(back.data[0]) : null;
  if (!m) throw new Error(`Credit memo ${made.ref} was created but could not be read back. Check it in Acumatica before doing anything else.`);
  const problems: string[] = [];
  if (m.customerId !== inv.customerId) problems.push(`customer is ${m.customerId}, expected ${inv.customerId}`);
  if (m.lines.length !== calc.length) problems.push(`it has ${m.lines.length} lines, expected ${calc.length}`);
  for (const c of calc) {
    const l = m.lines.find(x => x.inventoryId === PA_ITEM && Math.abs(x.qty - c.qty) < 1e-6 && Math.abs(x.unitPrice - c.diff) < 1e-3);
    if (!l) problems.push(`no line for ${c.description} at ${c.qty} x ${c.diff}`);
  }
  if (problems.length) throw new Error(`Credit memo ${made.ref} was created but does not match what was asked (${problems.join('; ')}). It was left On Hold; check it in Acumatica.`);
  return { ref: made.ref, id: m.id, total: m.total, taxTotal: m.taxTotal, status: m.status };
}
