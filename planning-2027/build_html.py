"""Build the single-file HTML app (Planning_2027.html).

    python3 build_html.py

Embeds (1) the field definitions from spec.py and (2) the PptxGenJS library from
vendor/pptxgen.bundle.js (MIT licence) into app.template.html, so the result is
one self-contained file that works offline - no server, no install.
"""
import json
import os

import spec

HERE = os.path.dirname(os.path.abspath(__file__))
FMT = {spec.PCT: "pct", spec.USD: "usd", spec.USD2: "usd2", spec.NUM: "num", spec.DATE: "date", "0.0": "num1"}
WIDE_MIN = 36   # columns at least this wide in the spreadsheet become multi-line text boxes


def fmt_of(f):
    return FMT.get(f, "")


def build(out=None):
    data = {
        "category": [dict(label=l, key=k, fmt=fmt_of(f), guide=g) for l, k, f, g in spec.CATEGORY_FIELDS],
        "sheets": [
            dict(key=s["key"], tab=s["tab"], title=s["title"], question=s["question"],
                 hint=s["hint"], note=s.get("note"),
                 cols=[dict(key=c[0], header=c[1], kind=c[3], fmt=fmt_of(c[4]), options=c[6] or None, w=c[2],
                            wide=(c[3] == "in" and c[2] >= WIDE_MIN and i > 0 and not c[6]))
                       for i, c in enumerate(s["cols"])])
            for s in spec.SHEETS
        ],
    }
    tpl = open(os.path.join(HERE, "app.template.html"), encoding="utf-8").read()
    lib = open(os.path.join(HERE, "vendor", "pptxgen.bundle.js"), encoding="utf-8").read()
    assert "</script" not in lib.lower()
    import base64
    for key, fn in (("__LOGO_WHITE__", "logo_white.png"), ("__LOGO_COLOR__", "logo_color.png"), ("__LOGO_ICON__", "icon.png")):
        with open(os.path.join(HERE, "assets", fn), "rb") as fh:
            tpl = tpl.replace(key, base64.b64encode(fh.read()).decode("ascii"))
    html = tpl.replace("__SPEC_JSON__", json.dumps(data, ensure_ascii=False)).replace("__PPTX_LIB__", lib)
    out = out or os.path.join(HERE, "Planning_2027.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    return out


if __name__ == "__main__":
    print("wrote", build())
