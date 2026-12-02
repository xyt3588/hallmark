---
name: hallmark-deck
description: "Slide deck skill built on Hallmark: presentations, pitch decks, talks, PPT and keynote-style slides that look designed, not generated. Use when the user asks for a deck, slides, a presentation, a PPT or a talk, or names hallmark-deck. Builds an HTML deck in a Hallmark theme, lints it, and exports PDF, PNG and .pptx."
argument-hint: "<prompt> | from <notes, outline or document path> | export <deck/index.html>"
version: 1.0.0
metadata:
  opencode/slash: "true"
---

# Hallmark Deck

Hallmark's floor, themes and taste, applied to slides. A deck is not a long web page cut into rectangles: it is an argument told one point at a time to a room (or to one reader), and each slide is a single screen that has to land in the seconds it is up. This skill keeps what Hallmark knows about material and type, and replaces its page anatomy with the anatomy of a talk.

**Needs Hallmark beside it.** Themes, photographs and the theme deal come from the Hallmark skill. `node <skill-dir>/scripts/deck.mjs locate` prints where it found Hallmark (a sibling `hallmark/` folder, the usual install folders, or `HALLMARK_DIR`). Below, `<hallmark>` is that path.

## The Floor

Binds every deck, none of it waivable. Numbers are the gates in [`references/gates.md`](references/gates.md).

1. One slide, one point. Every slide has exactly one `h1` or `h2`, and it states the point as a sentence, not a topic label. (D1, J1)
2. Words on screen: at most 75 on a live deck, 140 on a deck sent to be read. What the speaker says lives in `<aside class="notes">`. (D2)
3. Nothing under 24px on the 1920 x 1080 canvas; body text is 36px. (D8, D18)
4. Every colour and every font goes through a token in `tokens.css`. (D9)
5. No eyebrows, no labels in tracked capitals or small caps, no middle-dot meta strings, no emoji. (D10, D11)
6. No text runs off a slide, is clipped, collides with other text, or falls under 4.5:1 contrast (3:1 at 48px and up). (D17, D19, D20)
7. Never an invented number, quote, logo, chart value or customer. A fact not given is a gap marked in the notes, not a placeholder that looks real. (J4)
8. Motion: never `transition: all`, never animate layout properties, always a `prefers-reduced-motion` fallback. (D12)
9. `slides.css` opens with the filled deck stamp. (D16)
10. Before handing back, run `node <skill-dir>/scripts/deck.mjs lint <deck>/index.html --render` and fix every FAIL; fix or waive every REFLEX.

## Flow

0. Pre-flight: read what the user gave (notes, a document, an old deck, data) and the project's `design.md` if there is one.
1. Ask once.
2. Story: the one-sentence argument, the arc, the slide list.
3. Direction: deal a Hallmark theme, or custom.
4. Load the slide and gate references.
5. The Picks block, once.
6. Build: scaffold, the title slide and the signature slide first, then the rest.
7. Sweep: lint with `--render`, the judged gates, look at every slide, export.

### 1. Ask once

One message, even on a short prompt:

> *Before I build, five things. 1. **Material**, the one that matters most: your notes, outline or document; real numbers with their source; screenshots, photos, charts' data, quotes with who said them, logos you may use. Paste them or give paths. I never invent a number, a quote or a logo. 2. **Audience**: who is in the room, and what do they already believe? 3. **The ask**: what should they think, decide or do at the end? 4. **Setting**: presented live (how many minutes?) or sent to be read alone? 5. **Tone**: pick an extreme (editorial, brutalist, soft, technical, luxury, playful, austere). Or say **go ahead** and I will infer and tell you what I picked.*

Skipped fields are inferred and stated in one line; facts are never inferred. Default setting: live, ten minutes. When the prompt already answers everything, do not ask.

### 2. Story

Read [`references/story.md`](references/story.md). In order:

- **The argument:** one sentence a listener could repeat to a colleague and disagree with. If you cannot write it, the deck is a list of topics; ask or infer harder.
- **The arc:** pick one from `story.md` § Arcs by the ask and the audience (problem to proof, situation complication resolution, before and after, the one number, the walk-through, the decision).
- **The slide list:** one line per slide, each line a headline that is a full claim. Count: about one slide per minute live (a 10 minute talk is 8 to 12 slides); a read deck is 6 to 15. Read the headlines alone in order: they must tell the whole argument. This is the **headline test**, and a deck that fails it is rewritten here, before any CSS.
- **Signature:** the one slide the room will remember (the number set huge, the before and after side by side, the product doing its one job, the photograph that is the place). It goes in the stamp and is built first after the title.

### 3. Direction

The first match wins:

1. **The user named a theme** → use it.
2. **Custom** ("custom", "bespoke", "no theme", or a brand with its own palette) → `deck.mjs scaffold --custom`, fill every token from the brand or from `<hallmark>/references/direction.md`. A real brand runs `<hallmark>/references/brand-truth.md`; never theme a brand from memory.
3. **Everything else deals a theme** with Hallmark's own dealer:

```
node <hallmark>/scripts/theme.mjs deal --genre <genre> --prompt "<the deck's subject and tone>"
```

Genre as in Hallmark: AI, music, film, dark, atmospheric → `atmospheric`; SaaS, developer, B2B, data, finance → `modern-minimal`; playful, kids, community, games → `playful`; otherwise `editorial`. Look at the three pictures, pick the one whose material can carry this talk, say why, and read only `<hallmark>/references/themes/<slug>.md`. From the theme take its palette balance, type voice, surfaces, controls' material and voice. Ignore what it says about page sections, navs, heroes and scroll: a slide has none of those.

### 4. Load

[`references/slides.md`](references/slides.md) (the canvas, the scale, the compositions) and [`references/gates.md`](references/gates.md). Only when needed: `<hallmark>/references/data-viz.md` for a chart, `<hallmark>/references/imagery.md` § 1 and § 4 for photographs and product screenshots, `<hallmark>/references/texture.md` when the theme names a texture.

### 5. The Picks block

```markdown
**Hallmark Deck · v1.0.0**

- **Argument** · Late invoices are a writing problem, not a money problem, and the tool writes the letters
- **Arc** · problem to proof · live, 10 minutes, 8 slides · ask: sign up today
- **Theme** · Coral, dealt 2/3 (warm grey, cotton stock, General Sans) · why: the talk is about letters and money
- **Signature** · slide 3, "2 minutes" set at figure size on the ink board
- **Slides** · 1 title · 2 statement (four emails per late invoice) · 3 figure · 4 sequence · 5 picture (the letter the client gets) · 6 compare · 7 quote · 8 the ask
- **Material** · real: the setup time, the user interviews · pictures: the product built on slide 5 · absent: logos, revenue, customer count
- **Sweep** · run after build
```

### 6. Build

- **Scaffold:** `node <skill-dir>/scripts/deck.mjs scaffold <slug> --out <dir> --title "<title>" --lang <lang>` (`--dealt "<n>/3, seed <seed>"` after a deal; `--custom` on a custom run). It writes `index.html` (the shell with the theme's font links), `tokens.css` (the theme's tokens plus the deck scale), `deck.css` (the runtime: stage, keys, notes, print; leave it alone), `slides.css` (the stamp skeleton; your styles) and `deck.js`.
- **Markup:** each slide is `<section class="slide" data-kind="<kind>" aria-label="Slide n">` inside `<main class="deck">`, holding one `h1` (title slide) or `h2`, its content, and `<aside class="notes">` with what is said. `data-kind` is one of the compositions in `slides.md` § Compositions.
- **Title slide and signature first.** Write both, run the lint with `--render`, export PNGs and look at them before building the rest.
- **One composition per slide, varied:** never three slides of one kind in a row (D15), never three bullet slides in a row (D5). A list is at most five items, one list per slide, never nested (D4).
- **Pictures:** the user's, screenshots of the real product (`<hallmark>/scripts/capture.mjs`), or library photographs (`node <hallmark>/scripts/theme.mjs photos "<subject>" --theme <slug>`), each credited on the closing slide or in a final credits slide. Never a stock-site URL or a drawn illustration.
- **Charts:** one chart per slide, one message, the headline says what it shows; built as inline SVG or HTML with token colours, the data from the user only.
- **Language:** set `--lang`; for Chinese, Japanese or Korean text read `slides.md` § CJK.
- **Stamp:** fill every field of the scaffold's stamp in `slides.css`, then the critique line (`gates.md` § Critique), then any waivers.

### 7. Sweep

1. `node <skill-dir>/scripts/deck.mjs lint <dir>/index.html --render` (add `--setting read` for a read deck if the stamp does not say so). Fix every FAIL, fix or waive every REFLEX, re-run until clean.
2. Walk the judged gates (`gates.md` § Judged), headline test included.
3. `node <skill-dir>/scripts/deck.mjs export <dir>/index.html --png` and look at every slide picture. Fix what reads wrong at a glance.
4. Export what the user needs: `--pdf` (the default handout and the safest file to send), `--pptx` (one full-bleed picture per slide plus the speaker notes; it presents exactly as designed but its text is not editable, say so), `--png`. Use `--scale 2` for a projector or a large screen. Without a browser, tell the user to open `index.html` and print to PDF (the print styles put one slide per page).
5. Close with the material ask: every gap in the notes, and the one piece of material that would most improve the deck.
6. Update the Picks block's last row: `Lint 0 FAIL · Reflex 1 (waived D7) · exported: pdf, pptx`.

**Presenting:** open `index.html` in a browser. Arrow keys, space and page keys move; `N` shows the notes under the slide; `F` full screen; `O` or Escape shows every slide; `C` shows the slide count; `#5` in the URL opens slide 5.

## Editable PowerPoint

This skill's .pptx is a faithful picture of each slide. When the user needs to edit text in PowerPoint or Keynote, say so plainly, and hand over the HTML deck as the source of truth; if the harness offers a native PPTX skill, it can rebuild the deck from the slide list and notes, using this deck's tokens as its palette and faces.
