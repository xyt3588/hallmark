# Native PowerPoint

Read for route B (a new deck that must stay editable in PowerPoint or Keynote) and route C (reading or editing an existing `.pptx` or `.potx`). The story, the headline test, the compositions and the judged gates still bind; only the medium changes. Scripts live in `<skill-dir>/scripts/pptx/` (from Anthropic's pptx skill, Apache 2.0, see its `NOTICE.md`).

| Task | Approach |
| --- | --- |
| **Create** an editable deck | a `pptxgenjs` script, built as a structured deck in the Hallmark theme (§ 2) |
| **Edit** an existing deck, or build from a template | unpack, edit `ppt/slides/slideN.xml`, zip (§ 4) |
| **Read** a deck | `python <skill-dir>/scripts/pptx/slide_text.py deck.pptx`; a picture grid with `thumbnail.py deck.pptx <prefix>` |

## 1. Scripts

| Script | What it does |
| --- | --- |
| `scripts/pptx/slide_text.py deck.pptx` | every slide's title, text, tables, chart data, alt text and notes, as Markdown; reads `.potx` too |
| `scripts/pptx/thumbnail.py deck.pptx <prefix>` | a labelled grid of every slide for picking template layouts; always pass a prefix named after the deck, or grids overwrite each other |
| `scripts/pptx/add_slide.py unpacked/ slide2.xml [--after slideN.xml]` | duplicate a slide or a layout with all the package bookkeeping; on a file, pass `-o out.pptx` or it rewrites the input |
| `scripts/pptx/clean.py unpacked/` | delete slides, media and rels no longer referenced; run after `<p:sldIdLst>` is final |
| `scripts/pptx/apply_theme.cjs` | `const { applyTheme } = require("<skill-dir>/scripts/pptx/apply_theme.cjs")`, then `await applyTheme("deck.pptx", THEME)` after `pres.writeFile()`; also `node apply_theme.cjs deck.pptx theme.json` |
| `scripts/pptx/office/validate.py deck.pptx [--original src.pptx]` | schema, relationship, content-type, chart and slide checks, each failure naming its fix; `--original` for anything built from a template |
| `scripts/pptx/office/soffice.py --headless --convert-to pdf deck.pptx` | LibreOffice wrapper; bare `soffice` can hang in a sandbox |

Needs: `pptxgenjs` (npm; try `require('pptxgenjs')` first, `npm install pptxgenjs` only if it fails, and run with `NODE_PATH` pointing at the global modules when it is installed globally), `python-pptx`, `Pillow`, `defusedxml`, `lxml`, LibreOffice and `pdftoppm` for the visual check.

## 2. A structured deck in the Hallmark theme

**The theme.** `node <skill-dir>/scripts/deck.mjs pptx-theme <slug> --out theme.json` turns the dealt Hallmark theme into a pptxgenjs theme: twelve scheme colours in hex (ink as `dk1`, paper as `lt1`, the accent as `accent1`, its deep ink or focus as `accent2`, muted, rules and paper tints after it) and the theme's two faces, plus `safeHeadFontFace` and `safeBodyFontFace`. On a dark theme `dk1` holds the light ink and `lt1` the dark paper: always address them as `C.text1` and `C.background1`, never by name.

**The faces.** Fonts written into a `.pptx` render with whatever the viewer's machine has. The theme's own face (General Sans, Fraunces) only survives on machines that have it installed. Ask once: if the deck travels (sent to a client, opened on a conference PC), use the safe faces (Calibri, Cambria, Arial, Times New Roman, Century Schoolbook, Bookman Old Style); if it stays on the user's own machine with the fonts installed, use the theme's. Never Aptos. For Chinese text add `fontFace` per run only where Latin faces lack the glyphs: `Microsoft YaHei` (sans) or `SimSun` (serif) travel with Windows; `PingFang SC` with macOS.

Build it:

1. `const T = require('./theme.json'); const THEME = { name: T.name, headFontFace: <face>, bodyFontFace: <face>, colors: T.colors };`
2. `pres.layout = 'LAYOUT_16x9'` (10 x 5.625 in) before any slide. `pres.theme = { headFontFace, bodyFontFace }`; name no other font except chart text, which takes `"+mn-lt"`.
3. `const C = pres.SchemeColor` for every colour. Hex-only options (`valGridLine.color`, `catGridLine.color`, `shadow.color`, a one-series chart's `chartColors` beyond one) take `THEME.colors.<slot>`.
4. One layout per composition from `slides.md` § 4 with `defineSlideMaster()` (title, statement, figure, chart, picture, compare, list, closing; a band variant for the theme's ink slides). Text regions are named placeholders carrying position, size, weight and `color`. Slide numbers and any footer live on the layout, never on a slide.
5. Fill by name: `addSlide({ masterName })`, `addText(text, { placeholder: 'title' })` with no position or colour. Sections with `pres.addSection({ title })` only in talks over 20 minutes.
6. Notes with `slide.addNotes(text)`, once per slide: what is said, and every number's source.
7. `await pres.writeFile({ fileName })`, then `await applyTheme(fileName, THEME)`; until it runs, scheme colours resolve to Office's stock blue and orange.

**The scale in points** (the 1920 px canvas mapped onto 10 in): caption 10 pt, body 14 to 16 pt, lead 18 pt, dense headline 24 pt, headline 32 to 36 pt, statement and title 48 to 54 pt, figure 110 to 120 pt. Nothing under 10 pt. Margins 0.6 in; gaps 0.3 or 0.5 in, one of them throughout. Left-align headlines and body; titles do not end with a full stop.

## 3. pptxgenjs gotchas

- Coordinates past the slide edge are written, not clamped: the shape is simply off the slide.
- Hex colours: never `#`, never eight digits; both corrupt the file. Translucency is `transparency` (0 to 100) on fills and images, `opacity` on shadows.
- pptxgenjs mutates option objects in place: build a fresh options object for every `add*` call.
- Shadow `offset` must be at least 0; cast upward with `angle: 270`.
- `letterSpacing` is ignored; the option is `charSpacing`. Hallmark tracks nothing but the display face's own `--tracking-display`.
- Lists: `bullet: true` on each item, never a literal bullet character; `breakLine: true` on every item but the last; space items with `paraSpaceAfter`. At most five items, one list per slide.
- One `new pptxgen()` per output file.
- `rectRadius` only works on `ROUNDED_RECTANGLE`. Gradient fills are unsupported (and rarely wanted).
- Every `addText` without a placeholder needs `isTextBox: true`, and `margin: 0` wherever text must align with a shape.
- Charts stay native with `addChart()`; set `showTitle` and `title` (the claim), `showValue`, `chartColors` from the theme (the highlighted series in `accent1`, the rest in `accent3` and `accent4`), quiet axes in `accent3`, `catGridLine: { style: 'none' }`, `showLegend: false` for one series. On stacked bars `dataLabelPosition` must be `ctr`, `inEnd` or `inBase`. A combo with a secondary axis needs both `valAxes` and `catAxes`, two entries each.
- Never reorder the children of `<p:presentation>`.
- `pres.company` and a layout `title` are written unescaped: write `&amp;` for an ampersand there.
- `defineSlideMaster()` makes a layout, not a master; call them layouts to the user.
- Pictures: the user's files, product screenshots, or Hallmark library photographs (`node <hallmark>/scripts/theme.mjs photos "<subject>" --theme <slug> --save images`), credited on the closing slide. `addImage({ placeholder })` takes x and y but not size: pass `w` and `h`.

## 4. Editing existing decks and templates

```bash
python3 -c "import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall('unpacked')" deck.pptx
python <skill-dir>/scripts/pptx/add_slide.py unpacked/ slide2.xml --after slide2.xml
# reorder or delete slides by editing <p:sldIdLst> in ppt/presentation.xml
python <skill-dir>/scripts/pptx/clean.py unpacked/
# edit slide content in ppt/slides/slideN.xml
(cd unpacked && rm -f ../out.pptx && zip -XrDy ../out.pptx .)
python <skill-dir>/scripts/pptx/office/validate.py out.pptx --original deck.pptx
```

- An existing deck keeps its own design system: its template, fonts, colours and sizes. Hallmark's theme is not applied to it unless the user asks for a restyle; the story rules (one point per slide, claims as headlines, no invented facts) still apply to anything you write.
- Do all structural work (add, delete, reorder) before editing any slide's content; `add_slide.py` copies a slide verbatim and `clean.py` deletes any slide missing from `<p:sldIdLst>`.
- Never copy a slide file by hand. A duplicated slide still references its source's chart and embedded parts.
- With `python-pptx`: it cannot duplicate a slide, `text_frame.text = ...` collapses formatting (assign `run.text`), and it cannot read most template SVG or EMF art.
- Legacy `.ppt`: convert first with `soffice.py --headless --convert-to pptx file.ppt`. A `.potx` unpacks and packs the same; keep its extension.
- Parse XML with `defusedxml.minidom`; `xml.etree.ElementTree` rewrites namespace prefixes and corrupts the deck.
- Template slots are not source items: with three team members for a four-person slot, delete the fourth group entirely.
- One `<a:p>` per list item, copying the sibling `<a:pPr>`; let bullets inherit from the layout; text with leading or trailing spaces needs `xml:space="preserve"`.
- When deleting an animated shape, delete the slide's `<p:timing>` too.

## 5. QA

1. Content: `python <skill-dir>/scripts/pptx/slide_text.py out.pptx`. Read the headlines alone (the headline test), check order and typos, and on a template grep for leftovers: `| grep -iE "\bx{3,}\b|lorem|ipsum|\bTODO|\[insert"`.
2. File: `python <skill-dir>/scripts/pptx/office/validate.py out.pptx` (with `--original src.pptx` for a template). Fix faults in the generator and rebuild; a pass is not proof PowerPoint will not repair something.
3. Visual: render and look at every slide.

```bash
python <skill-dir>/scripts/pptx/office/soffice.py --headless --convert-to pdf out.pptx
rm -f slide-*.jpg && pdftoppm -jpeg -r 150 out.pdf slide && ls -1 "$PWD"/slide-*.jpg
```

Check first for text overflowing or cut off, then overlaps, uneven gaps, margins under 0.5 in, headlines at different heights across slides of one kind, a number split from its unit across lines, low contrast, and anything left from a template. LibreOffice substitutes fonts it lacks, so a theme face that is not installed previews approximately: leave 10 percent slack in its boxes. Fix, re-render only the changed slides, and stop.

4. The deck gates that a `.pptx` can break are judged by eye on the renders: D1 one headline, D2 and D3 word counts, D4 and D5 lists, D7 template slides, D10 no capitals or eyebrows on labels, D11 no meta strings or emoji, D14 notes, D15 variety, D17 to D20 overflow, size, contrast and collisions; and J1 to J7.
