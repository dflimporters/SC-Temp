# 2027 category planning pack

## Recommended: the HTML page
**`Planning_2027.html`** - one self-contained file (works offline, no install, no server).
Open it in Chrome / Edge / Safari. It looks and feels like a slide deck: one slide per planning
question, each with a table to fill in.

**Category managers**
1. Slide 1: type the category and manager name. Slide 2: 2026 result, 2027 targets, three key messages.
2. Slides 3-8: one question each. Type into the table (Tab / Enter move between cells), **+ Add row** for more,
   or paste a block of cells straight from Excel. Grey cells and the slide headline calculate themselves.
3. Last slide: check every question is answered, then **Download my answers** and send the
   `Category_<Name>_2027.json` file back. **Preview my deck** shows their slides as PowerPoint.
4. Answers also auto-save in the browser. `Alt + <- / ->` flips slides; the **Slides** button shows the slide list.

**Coordinator**
1. Open the file, go to the last slide ("Review & send"), scroll to *Coordinator: combine everyone's plans*.
2. Choose all returned `.json` files, check the counts (an orange 0 = unanswered question).
3. **Build combined deck** -> `2027_Plan.pptx` (roll-up slide + a section per category).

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
