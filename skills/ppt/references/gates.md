# Deck gates

The list of what the PPT skill refuses. `scripts/deck.mjs lint` checks every gate tagged M (static) or R (render, with `--render`); J gates are judged at Step 7. Tiers bind as in Hallmark: **Floor** never ships, **Reflex** is fixed or waived on the record, grades are `FAIL`, `REFLEX`, `WAIVED` and `NOTE`.

## Gates

| Gate | Tier | Class | Rule |
| --- | --- | --- | --- |
| D1 | Floor | M | every slide has exactly one `h1` or `h2` |
| D2 | Floor | M | words on screen at most 75 live, 140 read (CJK: two characters count as one word); notes do not count |
| D3 | Reflex | M | words on screen under 40 live, 80 read (quote and table slides exempt) |
| D4 | Reflex | M | one list per slide, at most five items, never nested |
| D5 | Reflex | M | never three bullet slides in a row |
| D6 | Reflex | M | headline at most 14 words |
| D7 | Reflex | M | no template slides: agenda, contents, thank you, questions, the end |
| D8 | Floor | M | no `font-size` under 24px (1.5rem) in the deck's CSS |
| D9 | Floor | M | colours and `font-family` only through tokens; no literal colour past `:root`, in CSS or in a `style` attribute |
| D10 | Floor | M | no eyebrow, kicker or overline; no capitals or small caps on labels (a theme whose heads are capitals keeps them on `h1` to `h3`); tracked labels are Reflex |
| D11 | Floor | M | no middle-dot or bar meta strings, no emoji on a slide |
| D12 | Floor | M | never `transition: all` or a transition on width, height, top or left; motion has a `prefers-reduced-motion: reduce` fallback |
| D13 | Floor | M | every image has `alt` |
| D14 | Reflex | M | a live deck has speaker notes on every slide |
| D15 | Reflex | M | never three slides of one `data-kind` in a row |
| D16 | Floor | M | `slides.css` opens with the filled Hallmark deck stamp |
| D17 | Floor | R | nothing runs off the slide (a `data-bleed` picture excepted) and no text is clipped |
| D18 | Floor | R | no rendered text under 24px |
| D19 | Floor | R | text contrast at least 4.5:1, or 3:1 at 48px and up (or 36px bold); text over a picture is judged by eye |
| D20 | Floor | R | no two text runs collide |
| J1 | Floor | J | each headline is a claim with a verb, not a topic label; the headline test passes (`story.md`) |
| J2 | Floor | J | one point per slide: a slide that argues two things is split |
| J3 | Reflex | J | the deck opens on its strongest real thing and ends on the ask |
| J4 | Floor | J | no invented number, quote, logo, customer or chart value; every figure has its source in the notes |
| J5 | Reflex | J | a chart says one thing, its headline states it, data is labelled directly, one series highlighted |
| J6 | Reflex | J | text over a photograph is readable at a glance (a scrim from the theme's ink, or the text beside the picture) |
| J7 | Reflex | J | the signature slide is the most memorable slide in the exported PNGs |

## Waivers

A Reflex gate is waived in `slides.css`, below the critique line, with a reason about this deck of at least 24 characters:

```css
/* Hallmark deck · waive D5 · the three steps of the setup are read aloud as a checklist */
```

A waiver naming a Floor gate is ignored.

## Critique

Before the sweep, score the planned deck 1 to 5; anything under 3 is revised first. The scores go in the stamp's critique line.

| Axis | 3 | 5 |
| --- | --- | --- |
| **A**rgument | has a point | has a claim a listener could repeat and disagree with |
| **H**eadlines | each slide has a claim | the headlines alone tell the whole talk |
| **D**ensity | every slide under the word ceiling | every slide reads in five seconds |
| **S**ignature | one strong slide | one slide the room will still describe tomorrow |
| **P**roof | the claims have some support | every claim has a real fact, picture or demo behind it |
