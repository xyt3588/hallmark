# Slides

Read at Step 4. The canvas, the scale, the compositions a slide can take, and how a Hallmark theme becomes a deck.

## 1. The canvas

- Every slide is 1920 x 1080 CSS pixels, scaled to fit the screen by `deck.js` and printed one per page. Design at that size; never use `vw`, `vh` or media queries inside a slide.
- Margins: `--margin-x` 120px, `--margin-y` 96px. A 12-column grid inside them with `--gap-columns` 40px (`grid-template-columns: repeat(12, minmax(0, 1fr))`).
- Only a full-bleed picture crosses the margins; give it `data-bleed` so the render gate does not count it as overflow.
- The slide is the only frame. No browser or device chrome drawn around a screenshot, no card inside a card, no box around the whole slide.

## 2. The scale

From `tokens.css`, fixed pixel steps chosen to read from the back of a room:

| Token | Size | Use |
| --- | --- | --- |
| `--text-caption` | 26px | sources, credits, axis labels; the floor is 24px |
| `--text-body` | 36px | body text and list items |
| `--text-lead` | 44px | the one sentence under a headline |
| `--text-title` | 60px | headlines on dense slides (a chart, a table, a comparison) |
| `--text-section` | 88px | the usual headline |
| `--text-display` | 136px | the title slide, a statement slide |
| `--text-figure` | 300px | the one number on a figure slide |

Headlines take the theme's display face, `--display-weight` and `--tracking-display`, one weight and one colour, never one coloured or italic word. Body line-height 1.35; headlines 1.05 (1.15 or more for CJK).

## 3. Density

- **Live:** aim under 40 words on screen, ceiling 75. The speaker carries the rest.
- **Read:** aim under 80, ceiling 140. Still one point per slide.
- One idea, set big. When a slide needs more words, it is two slides, or the words belong in the notes.
- White space is not empty: a statement slide with one sentence on the paper is a composition, and a good one.

## 4. Compositions

`data-kind` names the composition. Vary them: never three of one kind in a row.

| Kind | What it is | How it is set |
| --- | --- | --- |
| `title` | the deck's name and its promise | `h1` at `--text-display`, one lead sentence, the speaker and the date in caption size; bottom-left or set big across the slide, never centred over a stock photo |
| `statement` | one claim, nothing else | `h2` at `--text-display`, up to three lines, on the paper or on the theme's ink band |
| `figure` | one number that is the point | the figure at `--text-figure` in the display face, its unit beside it smaller, the headline under it saying what it means, the source in the notes |
| `chart` | one comparison or trend | headline at `--text-title` saying what the chart shows; one chart across columns 1 to 12 or 1 to 8 with the takeaway beside it; label the data directly, no legend if it can be avoided; one highlighted series in the accent, the rest in ink tints |
| `picture` | a photograph, a screenshot, the product built | the picture big (at least half the slide, often full bleed), the headline in a quiet corner or a column beside it; one picture, not a collage |
| `compare` | two things side by side: before and after, us and them, option A and B | two columns of equal weight, each with a short label in body size and the thing itself; the headline says which wins |
| `sequence` | three or four steps | a row or a column of numbered steps, each a short line; numbers in the display face, not circles |
| `list` | up to five parallel items | one list, the headline carries the point, items are short phrases in body size; set as a ruled list or a column, not as cards |
| `quote` | a real quote with who said it | the quote at `--text-lead` or larger, the name and role in caption size; only quotes the user gave |
| `table` | a small grid of facts | at most five rows and four columns, rules from the theme, figures in the theme's tabular face |
| `section` | a divider in a long talk | a claim at `--text-display`, on the theme's band colour; only in talks over 20 minutes |
| `closing` | the ask | the action in one sentence, the one link or contact, credits in caption size |

## 5. Theme into deck

A Hallmark theme is a material. On slides:

- **Palette balance:** most slides on `--color-paper`; the theme's ink band or board for one to three slides of weight (the signature, a statement, the ask). Never alternate paper and band on every slide.
- **The accent** keeps the role the theme gives it (a signal, a pressed state, a link): on slides it marks the one highlighted thing on a chart or a figure, never a heading colour or a background wash.
- **Surfaces, texture and controls:** the theme's stock, rules and edges dress pictures, quotes and tables. Its buttons have no job on a slide; its link style serves the closing slide.
- **Range:** a theme's Range bullets suggest what the material makes without a photograph. Read them as slide ideas (the price on the board becomes a `figure` slide on the band).
- **Photographs** take the theme's treatment: `base.css` from `theme.mjs scaffold` is not used in a deck, so copy the theme's `photo:` treatment into `slides.css` as a filter on `.slide img` when the deck has photographs.
- **Ignore** everything about navs, heroes, sections, scroll, hover and page width.

## 6. CJK

- Display line-height 1.15 to 1.25; body 1.6. Tight Latin leading makes Chinese glyphs collide (D20).
- Headline length: about 28 characters at most (the lint counts two characters as one word).
- When the theme's display face has no CJK glyphs, add a CJK face after it in the token, never in a rule: `--font-display: "General Sans", "Noto Sans SC", "PingFang SC", sans-serif;`, and add the Noto Sans SC link from Google Fonts to `index.html`. A serif theme pairs with "Noto Serif SC".
- No letter-spacing on CJK text, positive or negative.
- Punctuation: full-width in Chinese copy; no middle dots as separators.

## 7. Motion

Slide changes are a short fade, already in `deck.css`. Inside a slide, nothing moves unless the motion is the point (a chart line drawing itself on the signature slide), and then once, transforms and opacity only, with a reduced-motion fallback that shows the end state. No build-in bullets.
