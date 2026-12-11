# 2027 category planning pack

## Recommended: the HTML page
**`Planning_2027.html`** - one self-contained file (works offline, no install, no server).
Open it in Chrome / Edge / Safari.

**Category managers**
1. Open the file, fill in the Category box and the six questions (yellow = type, grey = calculated).
2. Click **Download my answers** - this saves `Category_<Name>_2027.json`. Send that file back.
3. Optional: **Preview my deck** shows their own slides. Answers also auto-save in the browser.

**Coordinator**
1. Open the file, go to the **Combine plans & build deck** tab.
2. Choose all the returned `.json` files, check the counts (a 0 = unanswered question).
3. Click **Build combined deck** -> `2027_Plan.pptx` (roll-up slide + a section per category).

## Alternative: Excel
`Category_Planning_2027_TEMPLATE.xlsx` (same six questions, one tab each) + `build_deck.py`:

    python3 build_deck.py returns -o 2027_Plan.pptx --split

`returns/` may contain Excel files, HTML answer files (`.json`), or a mix.
Needs `pip install openpyxl python-pptx`.

## Files
| File | Purpose |
|---|---|
| `Planning_2027.html` | The finished app (generated - do not edit by hand) |
| `app.template.html`, `build_html.py` | Source for the app; `python3 build_html.py` regenerates it |
| `spec.py` | Single definition of every question/column - drives the HTML, the Excel template and the Python deck builder |
| `vendor/pptxgen.bundle.js` | PptxGenJS 4.0.1 (MIT) - embedded in the HTML to make the .pptx in the browser |
| `build_template.py`, `build_deck.py` | Excel template and Python deck builder |
| `SAMPLE_deck_dummy_data.pptx` | Example output with obviously fake data |

To change a question or column: edit `spec.py`, then run `build_html.py` and `build_template.py`.
