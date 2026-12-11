"""Create the blank Excel workbook each category manager fills in.

    python3 build_template.py [output.xlsx]
"""
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from openpyxl.utils import get_column_letter

from spec import SHEETS, CATEGORY_FIELDS, HEADER_ROW, FIRST_ROW, LAST_ROW, PCT

NAVY = "1F3A5F"
INPUT_FILL = PatternFill("solid", fgColor="FFF8DC")     # pale yellow = type here
CALC_FILL = PatternFill("solid", fgColor="E7E9EE")      # grey = formula
HEAD_FILL = PatternFill("solid", fgColor=NAVY)
THIN = Side(style="thin", color="C8CCD4")
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)


def build(path):
    wb = Workbook()

    # ---------------------------------------------------------------- Start Here
    ws = wb.active
    ws.title = "Start Here"
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 3
    ws.column_dimensions["B"].width = 110
    lines = [
        ("2027 Category Plan", Font(size=20, bold=True, color=NAVY)),
        ("One workbook per category manager. Your answers feed straight into the planning presentation - "
         "you do not need to build any slides.", Font(size=11)),
        ("", None),
        ("How to fill it in", Font(size=13, bold=True, color=NAVY)),
        ("1.  'Category' tab: name, 2026 result, 2027 targets and your three key messages.", None),
        ("2.  Tabs 1-6: one tab per planning question we agreed with the MD. One row per customer / product. "
         "Use as many of the 20 rows as you need.", None),
        ("3.  Yellow cells = you type or pick from a dropdown.  Grey cells = formulas, leave them alone.", None),
        ("4.  Short, specific answers beat long ones - each row appears on a slide.", None),
        ("5.  Save as  Category_<YourCategory>_2027.xlsx  and send it back by:  ____________", None),
        ("", None),
        ("The six questions", Font(size=13, bold=True, color=NAVY)),
    ]
    for s in SHEETS:
        lines.append((f"{s['tab']}:  {s['question']}", None))
    lines += [
        ("", None),
        ("Rules of thumb", Font(size=13, bold=True, color=NAVY)),
        ("GP% is always (price - cost) / price.", None),
        ("Do not rename tabs, move columns or insert columns - the deck builder reads them by position.", None),
        ("Percent cells: type 35% or 0.35, not 35.", None),
    ]
    for i, (text, font) in enumerate(lines, start=2):
        c = ws.cell(row=i, column=2, value=text)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        if font:
            c.font = font

    # ---------------------------------------------------------------- Category
    ws = wb.create_sheet("Category")
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 38
    ws.column_dimensions["B"].width = 60
    ws.column_dimensions["C"].width = 60
    ws["A1"] = "Category summary"
    ws["A1"].font = Font(size=16, bold=True, color=NAVY)
    ws["A2"] = "Fill in the yellow cells."
    ws["A2"].font = Font(italic=True, color="666666")
    for i, (label, key, fmt, guide) in enumerate(CATEGORY_FIELDS, start=3):
        a = ws.cell(row=i, column=1, value=label)
        a.font = Font(bold=True)
        b = ws.cell(row=i, column=2)
        b.fill = INPUT_FILL
        b.border = BOX
        b.alignment = Alignment(wrap_text=True, vertical="top")
        if fmt:
            b.number_format = fmt
        g = ws.cell(row=i, column=3, value=guide)
        g.font = Font(italic=True, color="888888")
    growth_row = 3 + len(CATEGORY_FIELDS)
    ws.cell(row=growth_row, column=1, value="2027 sales growth (auto)").font = Font(bold=True)
    g = ws.cell(row=growth_row, column=2, value='=IF(OR(B5="",B7="",B5=0),"",B7/B5-1)')
    g.number_format = PCT
    g.fill = CALC_FILL
    g.border = BOX
    for r in (9, 10, 11, 12):
        ws.row_dimensions[r].height = 36 if r != 12 else 54

    # ---------------------------------------------------------------- data tabs
    for spec in SHEETS:
        ws = wb.create_sheet(spec["tab"])
        ws.sheet_view.showGridLines = False
        ncol = len(spec["cols"])
        ws["A1"] = spec["title"]
        ws["A1"].font = Font(size=15, bold=True, color=NAVY)
        ws["A2"] = spec["question"]
        ws["A2"].font = Font(bold=True)
        ws["A3"] = spec["hint"]
        ws["A3"].font = Font(italic=True, color="666666")
        for r in (2, 3):
            ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=min(ncol, 9))
            ws.cell(row=r, column=1).alignment = Alignment(wrap_text=True, vertical="top")
            ws.row_dimensions[r].height = 32
        ws.row_dimensions[HEADER_ROW].height = 48

        letter = {c[0]: get_column_letter(i) for i, c in enumerate(spec["cols"], start=1)}
        for i, (key, header, width, kind, fmt, formula, options) in enumerate(spec["cols"], start=1):
            L = get_column_letter(i)
            ws.column_dimensions[L].width = width
            h = ws.cell(row=HEADER_ROW, column=i, value=header)
            h.font = Font(bold=True, color="FFFFFF")
            h.fill = HEAD_FILL
            h.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
            h.border = BOX
            dv = None
            if options:
                dv = DataValidation(type="list", formula1='"' + ",".join(options) + '"', allow_blank=True)
                ws.add_data_validation(dv)
            for r in range(FIRST_ROW, LAST_ROW + 1):
                c = ws.cell(row=r, column=i)
                c.border = BOX
                c.alignment = Alignment(wrap_text=True, vertical="top")
                if fmt:
                    c.number_format = fmt
                if kind == "calc":
                    refs = {k: f"{v}{r}" for k, v in letter.items()}
                    c.value = formula.format(**refs)
                    c.fill = CALC_FILL
                else:
                    c.fill = INPUT_FILL
                if dv:
                    dv.add(c)
        ws.freeze_panes = ws.cell(row=FIRST_ROW, column=2)

        # sheet-specific highlights
        if spec["key"] == "jan":
            rng = f"{letter['gp_after']}{FIRST_ROW}:{letter['gp_after']}{LAST_ROW}"
            ws.conditional_formatting.add(rng, FormulaRule(
                formula=[f'AND(ISNUMBER({letter["gp_after"]}{FIRST_ROW}),'
                         f'{letter["gp_after"]}{FIRST_ROW}<{letter["gp_before"]}{FIRST_ROW})'],
                font=Font(color="C00000", bold=True)))
        if spec["key"] == "gp":
            rng = f"{letter['gp_now']}{FIRST_ROW}:{letter['gp_now']}{LAST_ROW}"
            ws.conditional_formatting.add(rng, FormulaRule(
                formula=[f'AND(ISNUMBER({letter["gp_now"]}{FIRST_ROW}),{letter["gp_tgt"]}{FIRST_ROW}<>"",'
                         f'{letter["gp_now"]}{FIRST_ROW}<{letter["gp_tgt"]}{FIRST_ROW})'],
                font=Font(color="C00000", bold=True)))

    wb.save(path)
    return path


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "Category_Planning_2027_TEMPLATE.xlsx"
    print("wrote", build(out))
