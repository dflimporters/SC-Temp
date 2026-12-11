# 2027 category planning pack

## The page: `Planning_2027.html`
A slide-style form. One slide per planning question, each with a table to fill in.
Hosted link: https://claude.ai/artifact/UimuqR6KpbiJFjPgSpdn3D (private until shared from the page's Share menu).
The same file also works offline - just open it in a browser.

**Slides:** Categories -> 1 Lapsed customers -> 2 Key product penetration -> 3 Stock-outs and volumes ->
4 GP% on key items -> 5 Phase-out -> 6 January price increases -> Review & send.

**Several categories, one link.** Slide 1 lists your categories. Type your name and a category and click
**+ Add**. Come back to the same link any time to open or add another. Each category is saved separately.

**Where answers are saved**
- *Attached file (recommended, no sign-in):* send `Planning_2027.html` by email. It opens in any browser and
  saves answers in that browser, on that computer. On the last slide each manager clicks **Download PowerPoint**
  (one category, or all their categories in one deck) and emails the .pptx back. **Save a backup of my answers**
  is an optional safety copy.
- *Hosted claude.ai link:* needs a Claude sign-in; with edit access answers also save to a shared plan.

Tips: Enter/Tab move between cells; **+ Add row**; paste a block of cells from Excel into the first cell;
`Alt + <- / ->` flips slides; the **Slides** button shows the slide list.

## Excel / Python route (optional)
`Category_Planning_2027_TEMPLATE.xlsx` + `build_deck.py`:

    python3 build_deck.py returns -o 2027_Plan.pptx --split

`returns/` may hold Excel files, answer files (`.json`), or a mix. Needs `pip install openpyxl python-pptx`.

## Files
| File | Purpose |
|---|---|
| `Planning_2027.html` | The finished page (generated - do not edit by hand) |
| `app.template.html`, `build_html.py` | Source; `python3 build_html.py` regenerates the page |
| `spec.py` | Single definition of every question, column and the January supplier-increase reminder |
| `vendor/pptxgen.bundle.js` | PptxGenJS 4.0.1 (MIT), embedded to build the .pptx in the browser |
| `build_template.py`, `build_deck.py` | Excel template and Python deck builder |

To change a question or column: edit `spec.py`, run `build_html.py` and `build_template.py`, then
republish the page.
