# 2027 category planning pack

| File | What it is |
|---|---|
| `Category_Planning_2027_TEMPLATE.xlsx` | Blank workbook - one copy per category manager. Tabs 1-6 = the six planning questions. |
| `build_deck.py` | Reads the filled workbooks and builds the PowerPoint (roll-up + one section per category). |
| `build_template.py`, `spec.py` | Regenerate the template. `spec.py` defines every column, so template and deck stay in sync. |
| `SAMPLE_deck_dummy_data.pptx` | Example output using obviously fake data. |

## Workflow
1. Send each manager the template; they save it as `Category_<Name>_2027.xlsx`.
2. Put all returned files in one folder, e.g. `returns/`.
3. `python3 build_deck.py returns -o 2027_Plan.pptx --split`
   (`--split` also writes one deck per category.)
4. Review, tweak wording, present.

Needs `pip install openpyxl python-pptx`.
