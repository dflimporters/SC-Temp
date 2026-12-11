"""Turn the filled-in category workbooks into the 2027 planning presentation.

    python3 build_deck.py <folder-or-files...> -o 2027_Plan.pptx [--split]

  <folder-or-files>  folder containing Category_*.xlsx / *.json, or the files themselves
  --split            also write one deck per category next to the combined deck
"""
import argparse
import datetime as dt
import glob
import os
import sys

from openpyxl import load_workbook
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.util import Inches, Pt

from spec import SHEETS, CATEGORY_FIELDS, HEADER_ROW, FIRST_ROW, LAST_ROW

NAVY = RGBColor(0x1F, 0x3A, 0x5F)
TEAL = RGBColor(0x1B, 0x8A, 0x8F)
LIGHT = RGBColor(0xF2, 0xF4, 0xF8)
GREY = RGBColor(0x66, 0x66, 0x66)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
RED = RGBColor(0xC0, 0x00, 0x00)
ROWS_PER_SLIDE = 6


# ----------------------------------------------------------------- reading
def num(v):
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    try:
        return float(str(v).replace("$", "").replace(",", "").replace("%", "").strip())
    except ValueError:
        return None


def pct(v):
    """Percent cells are stored as fractions; forgive a manager typing 35 for 35%."""
    n = num(v)
    if n is None:
        return None
    return n / 100 if abs(n) > 1.5 else n


def text(v):
    if v is None:
        return ""
    if isinstance(v, dt.datetime):
        return v.strftime("%d %b %Y")
    return str(v).strip()


def derive(key, r):
    """Recompute the formula columns in Python so we never depend on Excel's cached values."""
    g = r.get
    if key == "pen":
        b, a, t, rev = num(g("buying")), num(g("active")), pct(g("pen_tgt")), num(g("avg_rev"))
        r["pen_now"] = b / a if b is not None and a else None
        r["add_cust"] = max(0, round(t * a - b)) if None not in (t, a, b) else None
        r["add_rev"] = r["add_cust"] * rev if r["add_cust"] is not None and rev is not None else None
    elif key == "stock":
        n, t, lead, saf = num(g("units_now")), num(g("units_27")), num(g("lead")), num(g("safety"))
        r["lift"] = t / n - 1 if t is not None and n else None
        r["annual"] = t * 12 if t is not None else None
        r["rop"] = round(t * 12 / 52 * (lead + saf)) if None not in (t, lead, saf) else None
    elif key == "gp":
        c, p, t = num(g("cost")), num(g("price")), pct(g("gp_tgt"))
        r["gp_now"] = (p - c) / p if c is not None and p else None
        r["price_need"] = c / (1 - t) if c is not None and t is not None and t < 1 else None
        r["price_pct"] = r["price_need"] / p - 1 if r["price_need"] is not None and p else None
        r["cost_need"] = p * (1 - t) if p is not None and t is not None else None
        r["cost_pct"] = 1 - r["cost_need"] / c if r["cost_need"] is not None and c else None
    elif key == "out":
        o, c, rate = num(g("onhand")), num(g("cost")), num(g("rate"))
        r["value"] = o * c if o is not None and c is not None else None
        r["months"] = o / rate if o is not None and rate else None
    elif key == "jan":
        c, s, p, pn = num(g("cost")), pct(g("sup_pct")), num(g("price")), num(g("price_new"))
        r["cost_new"] = c * (1 + s) if c is not None and s is not None else None
        r["price_pct"] = pn / p - 1 if p and pn is not None else None
        r["gp_before"] = (p - c) / p if c is not None and p else None
        r["gp_after"] = (pn - r["cost_new"]) / pn if pn and r["cost_new"] is not None else None
    return r


def load_json(path):
    """Answer file downloaded from Planning_2027.html."""
    import json
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    cat = dict(d["category"])
    cat["file"] = os.path.basename(path)
    if not text(cat.get("category")):
        cat["category"] = os.path.splitext(os.path.basename(path))[0]
    cat["tables"] = {}
    for spec in SHEETS:
        rows = [derive(spec["key"], {c[0]: r.get(c[0]) for c in spec["cols"]})
                for r in d["tables"].get(spec["key"], []) if text(r.get(spec["cols"][0][0]))]
        cat["tables"][spec["key"]] = rows
    return cat


def load_category(path):
    if path.lower().endswith(".json"):
        return load_json(path)
    wb = load_workbook(path, data_only=True)
    cat = {"file": os.path.basename(path)}
    ws = wb["Category"]
    for i, (_, key, _, _) in enumerate(CATEGORY_FIELDS, start=3):
        cat[key] = ws.cell(row=i, column=2).value
    if not text(cat.get("category")):
        cat["category"] = os.path.splitext(os.path.basename(path))[0]
    cat["tables"] = {}
    for spec in SHEETS:
        ws = wb[spec["tab"]]
        rows = []
        for r in range(FIRST_ROW, LAST_ROW + 1):
            row = {c[0]: ws.cell(row=r, column=i).value for i, c in enumerate(spec["cols"], start=1)}
            if not text(row[spec["cols"][0][0]]):
                continue
            rows.append(derive(spec["key"], row))
        cat["tables"][spec["key"]] = rows
    return cat


# ----------------------------------------------------------------- formatting
def money(v):
    v = num(v)
    if v is None:
        return "-"
    a = abs(v)
    s = f"${a/1e6:.1f}M" if a >= 1e6 else f"${a/1e3:.0f}K" if a >= 1e4 else f"${a:,.0f}"
    return "-" + s if v < 0 else s


def money2(v):
    v = num(v)
    return "-" if v is None else f"${v:,.2f}"


def p(v, d=1):
    v = num(v)
    return "-" if v is None else f"{v*100:.{d}f}%"


def n0(v):
    v = num(v)
    return "-" if v is None else f"{v:,.0f}"


def ssum(rows, key):
    return sum(num(r.get(key)) or 0 for r in rows)


def plural(n, one, many=None):
    return f"{n} {one if n == 1 else (many or one + 's')}"


def short(s, n=70):
    s = text(s)
    return s if len(s) <= n else s[: n - 1] + "…"


# ----------------------------------------------------------------- slide helpers
def new_prs():
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
    return prs


def blank(prs):
    return prs.slides.add_slide(prs.slide_layouts[6])


def tb(slide, x, y, w, h, txt, size=14, bold=False, color=NAVY, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    lines = txt if isinstance(txt, list) else [txt]
    for i, line in enumerate(lines):
        para = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        para.alignment = align
        run = para.add_run()
        run.text = line
        run.font.size, run.font.bold = Pt(size), bold
        run.font.color.rgb = color
    return box


def rect(slide, x, y, w, h, fill):
    s = slide.shapes.add_shape(1, Inches(x), Inches(y), Inches(w), Inches(h))
    s.fill.solid()
    s.fill.fore_color.rgb = fill
    s.line.fill.background()
    return s


def header(slide, title, kicker, page=None):
    rect(slide, 0, 0, 13.333, 0.12, NAVY)
    tb(slide, 0.6, 0.3, 12.1, 0.3, kicker.upper(), 11, True, TEAL)
    tb(slide, 0.6, 0.6, 12.1, 0.9, title, 26, True, NAVY)
    tb(slide, 0.6, 7.05, 8, 0.3, "2027 Planning", 9, False, GREY)


def kpis(slide, items, y=1.65):
    n = len(items)
    w = (12.1 - 0.2 * (n - 1)) / n
    for i, (label, value) in enumerate(items):
        x = 0.6 + i * (w + 0.2)
        rect(slide, x, y, w, 0.95, LIGHT)
        tb(slide, x + 0.1, y + 0.05, w - 0.2, 0.5, value, 22, True, NAVY)
        tb(slide, x + 0.1, y + 0.55, w - 0.2, 0.35, label, 10, False, GREY)


def table(slide, heads, rows, widths, y=2.85, size=12):
    shape = slide.shapes.add_table(len(rows) + 1, len(heads), Inches(0.6), Inches(y),
                                   Inches(sum(widths)), Inches(0.4 * (len(rows) + 1)))
    t = shape.table
    for i, w in enumerate(widths):
        t.columns[i].width = Inches(w)
    for ci, h in enumerate(heads):
        c = t.cell(0, ci)
        c.fill.solid()
        c.fill.fore_color.rgb = NAVY
        c.text = h
        para = c.text_frame.paragraphs[0]
        para.runs[0].font.size, para.runs[0].font.bold = Pt(size), True
        para.runs[0].font.color.rgb = WHITE
    for ri, row in enumerate(rows, start=1):
        for ci, val in enumerate(row):
            c = t.cell(ri, ci)
            c.fill.solid()
            c.fill.fore_color.rgb = LIGHT if ri % 2 else WHITE
            c.text = str(val)
            c.vertical_anchor = MSO_ANCHOR.MIDDLE
            run = c.text_frame.paragraphs[0].runs[0] if c.text_frame.paragraphs[0].runs else None
            if run:
                run.font.size = Pt(size)
                run.font.color.rgb = RGBColor(0x22, 0x22, 0x22)
    return t


def chunks(rows):
    return [rows[i:i + ROWS_PER_SLIDE] for i in range(0, len(rows), ROWS_PER_SLIDE)] or [[]]


def no_entries(slide):
    tb(slide, 0.6, 3.2, 12, 0.6, "No entries submitted for this question.", 18, False, GREY)


# ----------------------------------------------------------------- per-question slides
def slide_react(prs, cat, rows):
    pot = ssum(rows, "potential")
    prior = ssum(rows, "prior_sales")
    for i, part in enumerate(chunks(rows)):
        s = blank(prs)
        header(s, f"{plural(len(rows), 'lapsed customer')} could add {money(pot)} in 2027" + (" (cont.)" if i else ""),
               f"{cat['category']} · Reactivating large customers")
        if i == 0:
            kpis(s, [("Lapsed customers", str(len(rows))), ("Annual sales before drop-off", money(prior)),
                     ("2027 reactivation potential", money(pot))])
        if not rows:
            no_entries(s)
            continue
        table(s, ["Customer", "Last order", "Prior sales", "Why they stopped", "Action", "Owner / date", "Potential"],
              [[short(r["customer"], 40), text(r["last_order"]), money(r["prior_sales"]), short(r["reason"], 34),
                short(r["action"], 90), short(f"{text(r['owner'])} {text(r['due'])}".strip(), 22),
                money(r["potential"])] for r in part],
              [2.0, 1.1, 1.1, 1.7, 3.8, 1.5, 0.9], y=2.85 if i == 0 else 1.7)


def slide_pen(prs, cat, rows):
    inc = ssum(rows, "add_rev")
    for i, part in enumerate(chunks(rows)):
        s = blank(prs)
        header(s, f"Raising key product penetration is worth {money(inc)}" + (" (cont.)" if i else ""),
               f"{cat['category']} · Key product penetration")
        if i == 0:
            kpis(s, [("Key products", str(len(rows))), ("Customers to add", n0(ssum(rows, "add_cust"))),
                     ("Incremental revenue", money(inc))])
        if not rows:
            no_entries(s)
            continue
        table(s, ["Key product", "Penetration now", "Target 2027", "Customers to add", "Incremental revenue",
                  "Why this is realistic"],
              [[short(r["product"], 30), p(r["pen_now"], 0), p(pct(r["pen_tgt"]), 0), n0(r["add_cust"]),
                money(r["add_rev"]), short(r["why"], 80)] for r in part],
              [2.6, 1.3, 1.2, 1.3, 1.5, 4.2], y=2.85 if i == 0 else 1.7)


def slide_stock(prs, cat, rows):
    outs = ssum(rows, "outs")
    for i, part in enumerate(chunks(rows)):
        s = blank(prs)
        header(s, f"Procurement plan to end stock-outs: {n0(ssum(rows, 'annual'))} units to buy in 2027"
               + (" (cont.)" if i else ""), f"{cat['category']} · Stock-outs and purchase volumes")
        if i == 0:
            kpis(s, [("Products on the list", str(len(rows))), ("Stock-outs last 12 months", n0(outs)),
                     ("Annual units to buy 2027", n0(ssum(rows, "annual")))])
        if not rows:
            no_entries(s)
            continue
        table(s, ["Product", "Stock-outs (12m)", "Main cause", "Monthly units now → 2027", "Annual units",
                  "Reorder point", "Purchasing plan"],
              [[short(r["product"], 26), n0(r["outs"]), short(r["cause"], 24),
                f"{n0(r['units_now'])} → {n0(r['units_27'])}", n0(r["annual"]), n0(r["rop"]),
                short(r["action"], 60)] for r in part],
              [2.2, 1.0, 1.9, 1.6, 1.0, 1.0, 3.4], y=2.85 if i == 0 else 1.7)


def slide_gp(prs, cat, rows):
    low = [r for r in rows if r.get("gp_now") is not None and pct(r.get("gp_tgt")) is not None
           and r["gp_now"] < pct(r["gp_tgt"])]
    for i, part in enumerate(chunks(rows)):
        s = blank(prs)
        header(s, f"{len(low)} of {len(rows)} key items are below target GP%" + (" (cont.)" if i else ""),
               f"{cat['category']} · Improving GP% on key items")
        if i == 0:
            gps = [r["gp_now"] for r in rows if r.get("gp_now") is not None]
            kpis(s, [("Key items reviewed", str(len(rows))),
                     ("Average GP% now", p(sum(gps) / len(gps)) if gps else "-"),
                     ("Market can take increase", str(sum(1 for r in rows if text(r.get("market")) == "Yes")))])
        if not rows:
            no_entries(s)
            continue
        table(s, ["Key item", "GP% now", "Target", "Market can take?", "Price rise needed", "OR supplier cost cut",
                  "Action"],
              [[short(r["item"], 28), p(r["gp_now"]), p(pct(r["gp_tgt"]), 0), text(r["market"]) or "-",
                p(r["price_pct"]), p(r["cost_pct"]), short(r["action"], 55)] for r in part],
              [2.4, 0.9, 0.9, 1.3, 1.3, 1.4, 3.9], y=2.85 if i == 0 else 1.7)


def slide_out(prs, cat, rows):
    val = ssum(rows, "value")
    for i, part in enumerate(chunks(rows)):
        s = blank(prs)
        header(s, f"Phasing out {plural(len(rows), 'product')} frees {money(val)} of stock and space"
               + (" (cont.)" if i else ""), f"{cat['category']} · Products to phase out")
        if i == 0:
            kpis(s, [("Products to phase out", str(len(rows))), ("Stock value to release", money(val)),
                     ("Replacement products named", str(sum(1 for r in rows if text(r.get('replace')))))])
        if not rows:
            no_entries(s)
            continue
        table(s, ["Product", "GP%", "Stock value", "Months of stock", "Exit plan", "Start → out by",
                  "Replacement (GP%)"],
              [[short(r["product"], 26), p(pct(r["gp"]), 0), money(r["value"]),
                f"{num(r['months']):.1f}" if num(r["months"]) is not None else "-", short(r["exit"], 24),
                f"{text(r['start'])} → {text(r['end'])}".strip(" →"),
                short(text(r["replace"]) + (f" ({p(pct(r['gp_new']), 0)})" if num(r["gp_new"]) is not None else ""), 38)]
               for r in part],
              [2.2, 0.7, 1.1, 1.1, 2.0, 2.3, 2.7], y=2.85 if i == 0 else 1.7)


def slide_jan(prs, cat, rows):
    avg_sup = sum(pct(r["sup_pct"]) or 0 for r in rows) / len(rows) if rows else None
    avg_cust = sum(r["price_pct"] or 0 for r in rows) / len(rows) if rows else None
    eroded = [r for r in rows if r.get("gp_after") is not None and r.get("gp_before") is not None
              and r["gp_after"] < r["gp_before"] - 1e-9]
    for i, part in enumerate(chunks(rows)):
        s = blank(prs)
        header(s, f"January pricing: {plural(len(rows), 'increase')} passed on, {len(eroded)} with lower GP%"
               + (" (cont.)" if i else ""), f"{cat['category']} · January price increases")
        if i == 0:
            kpis(s, [("Products with an increase", str(len(rows))), ("Avg supplier increase", p(avg_sup)),
                     ("Avg customer price increase", p(avg_cust)),
                     ("GP% eroded on", f"{len(eroded)} items")])
        if not rows:
            no_entries(s)
            continue
        table(s, ["Product", "Supplier ↑", "New cost", "New Jan price", "Price ↑", "GP% before → after",
                  "Notified", "Key accounts at risk"],
              [[short(r["product"], 26), p(pct(r["sup_pct"])), money2(r["cost_new"]), money2(r["price_new"]),
                p(r["price_pct"]), f"{p(r['gp_before'])} → {p(r['gp_after'])}", text(r["notified"]) or "-",
                short(r["risk"], 40)] for r in part],
              [2.3, 0.9, 1.0, 1.1, 0.9, 1.7, 0.9, 3.3], y=2.85 if i == 0 else 1.7)


SLIDES = {"react": slide_react, "pen": slide_pen, "stock": slide_stock, "gp": slide_gp,
          "out": slide_out, "jan": slide_jan}


# ----------------------------------------------------------------- category + roll-up
def category_summary_row(cat):
    t = cat["tables"]
    s26, s27 = num(cat.get("sales26")), num(cat.get("sales27"))
    jan = t["jan"]
    return {
        "category": text(cat["category"]),
        "s26": s26, "s27": s27,
        "growth": s27 / s26 - 1 if s26 and s27 is not None else None,
        "gp26": pct(cat.get("gp26")), "gp27": pct(cat.get("gp27")),
        "react": ssum(t["react"], "potential"),
        "pen": ssum(t["pen"], "add_rev"),
        "out": ssum(t["out"], "value"),
        "jan": sum(r["price_pct"] or 0 for r in jan) / len(jan) if jan else None,
    }


def add_category(prs, cat):
    # divider / summary
    s = blank(prs)
    header(s, text(cat["category"]) + " - 2027 plan", f"Category plan · {text(cat.get('manager'))}")
    row = category_summary_row(cat)
    kpis(s, [("2026 net sales", money(row["s26"])), ("2027 target", money(row["s27"])),
             ("Growth", p(row["growth"])), ("GP% 2026 → 2027", f"{p(row['gp26'])} → {p(row['gp27'])}")])
    msgs = [text(cat.get(k)) for k in ("msg1", "msg2", "msg3") if text(cat.get(k))]
    tb(s, 0.6, 2.9, 12, 0.4, "Key messages", 16, True, TEAL)
    tb(s, 0.6, 3.35, 12, 3.4, [f"•  {m}" for m in msgs] or ["(none provided)"], 18, False, RGBColor(0x22, 0x22, 0x22))
    for spec in SHEETS:
        SLIDES[spec["key"]](prs, cat, cat["tables"][spec["key"]])
    if text(cat.get("support")):
        s = blank(prs)
        header(s, "What we need to deliver this plan", f"{text(cat['category'])} · Support needed")
        tb(s, 0.6, 1.8, 12, 4.5, text(cat["support"]), 20, False, RGBColor(0x22, 0x22, 0x22))


def add_rollup(prs, cats):
    rows = [category_summary_row(c) for c in cats]
    s = blank(prs)
    header(s, "2027 plan by category", "Company roll-up")
    body = [[r["category"], money(r["s26"]), money(r["s27"]), p(r["growth"]),
             f"{p(r['gp26'])} → {p(r['gp27'])}", money(r["react"]), money(r["pen"]), money(r["out"]),
             p(r["jan"])] for r in rows]
    tot26, tot27 = sum(r["s26"] or 0 for r in rows), sum(r["s27"] or 0 for r in rows)
    body.append(["TOTAL", money(tot26), money(tot27), p(tot27 / tot26 - 1) if tot26 else "-", "",
                 money(sum(r["react"] for r in rows)), money(sum(r["pen"] for r in rows)),
                 money(sum(r["out"] for r in rows)), ""])
    table(s, ["Category", "2026 sales", "2027 target", "Growth", "GP% 26 → 27", "Reactivation", "Penetration upside",
              "Stock to exit", "Avg Jan price ↑"], body, [2.2, 1.2, 1.2, 0.9, 1.6, 1.3, 1.4, 1.2, 1.1], y=1.8, size=11)
    tb(s, 0.6, 6.6, 12, 0.4, "Reactivation and penetration figures are 2027 revenue potential; "
       "stock to exit is stock value at cost.", 10, False, GREY)


def build(cats, out):
    prs = new_prs()
    s = blank(prs)
    rect(s, 0, 0, 13.333, 7.5, NAVY)
    tb(s, 0.8, 2.5, 11.5, 1.2, "2027 Planning", 48, True, WHITE)
    tb(s, 0.8, 3.7, 11.5, 0.8, "Category plans", 24, False, RGBColor(0xBF, 0xD7, 0xEA))
    if len(cats) > 1:
        add_rollup(prs, cats)
    for c in cats:
        add_category(prs, c)
    prs.save(out)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("inputs", nargs="+")
    ap.add_argument("-o", "--out", default="2027_Plan.pptx")
    ap.add_argument("--split", action="store_true")
    a = ap.parse_args()
    files = []
    for x in a.inputs:
        files += (sorted(glob.glob(os.path.join(x, "*.xlsx")) + glob.glob(os.path.join(x, "*.json"))) if os.path.isdir(x) else [x])
    files = [f for f in files if not os.path.basename(f).startswith(("~$", "Category_Planning_2027_TEMPLATE"))]
    if not files:
        sys.exit("no workbooks found")
    cats = [load_category(f) for f in files]
    print("wrote", build(cats, a.out), f"({len(cats)} categories)")
    if a.split:
        base = os.path.splitext(a.out)[0]
        for c in cats:
            safe = "".join(ch if ch.isalnum() else "_" for ch in text(c["category"]))
            print("wrote", build([c], f"{base}_{safe}.pptx"))


if __name__ == "__main__":
    main()
