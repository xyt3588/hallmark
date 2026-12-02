#!/usr/bin/env node
// PPT skill: slide decks built in a Hallmark theme, checked, and exported.
//
//   node deck.mjs locate
//   node deck.mjs pptx-theme <theme slug> [--out theme.json]     (a Hallmark theme as a pptxgenjs THEME, colours in hex)
//   node deck.mjs pack [--out dist] [--no-pictures]              (this skill plus the Hallmark parts it reads, as one folder and a .zip)
//   node deck.mjs scaffold <theme slug> | --custom [--out deck] [--title "<deck title>"] [--lang en] [--dealt "<n>/3, seed <seed>"] [--force]
//   node deck.mjs lint <deck/index.html> [--setting live|read] [--render] [--json]
//   node deck.mjs export <deck/index.html> [--pdf] [--png] [--pptx] [--out <dir>] [--scale 1|2]
//
// Zero dependencies. The render tier and the exports need Chrome plus puppeteer-core, puppeteer or
// playwright (local, global or HALLMARK_PUPPETEER), the same lookup as Hallmark's capture.mjs.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, rmSync, realpathSync } from 'node:fs';
import { join, dirname, resolve, relative, basename, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const VERSION = '1.0.0';
export const W = 1920;
export const H = 1080;

const argv = process.argv.slice(2);
const VALUED = new Set(['out', 'title', 'lang', 'dealt', 'setting', 'scale', 'hallmark']);
const SKILL = join(HERE, '..');
const flag = (k, d = null) => { const i = argv.indexOf('--' + k); const v = i >= 0 ? argv[i + 1] : undefined; return v !== undefined && !String(v).startsWith('--') ? v : d; };
const has = (k) => argv.includes('--' + k);
const positional = () => { const out = []; for (let i = 1; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) { if (VALUED.has(a.slice(2))) i++; continue; } out.push(a); } return out; };

function usage() {
  console.error(`usage:
  node deck.mjs locate
  node deck.mjs pptx-theme <theme slug> [--out theme.json]
  node deck.mjs pack [--out dist] [--no-pictures]
  node deck.mjs scaffold <theme slug> | --custom [--out deck] [--title "<deck title>"] [--lang en] [--dealt "<n>/3, seed <seed>"] [--force]
  node deck.mjs lint <deck/index.html> [--setting live|read] [--render] [--json]
  node deck.mjs export <deck/index.html> [--pdf] [--png] [--pptx] [--out <dir>] [--scale 1|2]`);
}

// ---------------------------------------------------------------- Hallmark lookup

export function findHallmark(explicit = flag('hallmark', process.env.HALLMARK_DIR || null)) {
  const home = homedir();
  const candidates = [
    explicit,
    join(HERE, '..', 'hallmark'),
    join(HERE, '..', '..', 'hallmark'),
    join(home, '.claude', 'skills', 'hallmark'),
    join(home, '.agents', 'skills', 'hallmark'),
    join(home, '.codex', 'skills', 'hallmark'),
    join(home, '.config', 'opencode', 'skills', 'hallmark'),
  ].filter(Boolean);
  return candidates.map((c) => resolve(c)).find((c) => existsSync(join(c, 'references', 'themes', 'index.json'))) || null;
}

// ---------------------------------------------------------------- scaffold

const DECK_SCALE = `  --slide-w: ${W}px; --slide-h: ${H}px; --margin-x: 120px; --margin-y: 96px; --gap-columns: 40px;
  --space-3xs: 2px; --space-2xs: 4px; --space-xs: 8px; --space-sm: 12px; --space-md: 16px; --space-lg: 24px; --space-xl: 40px; --space-2xl: 64px; --space-3xl: 96px; --space-4xl: 144px;
  --text-caption: 26px; --text-body: 36px; --text-lead: 44px; --text-title: 60px; --text-section: 88px; --text-display: 136px; --text-figure: 300px;
  --leading-body: 1.35; --leading-head: 1.05;
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1); --ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
  --dur-micro: 120ms; --dur-short: 220ms; --dur-long: 420ms;`;

const CUSTOM_TOKENS = `  --color-paper: FILL ME; --color-paper-2: FILL ME; --color-paper-3: FILL ME;
  --color-ink: FILL ME; --color-ink-2: FILL ME; --color-muted: FILL ME;
  --color-rule: FILL ME; --color-accent: FILL ME; --color-accent-ink: FILL ME; --color-focus: FILL ME;
  --font-display: FILL ME; --font-body: FILL ME; --font-outlier: var(--font-body);
  --radius-card: FILL ME; --rule-hair: 1px; --tracking-display: FILL ME; --display-weight: FILL ME;`;

export function themeParts(src) {
  const tok = /```css\s*\n:root\s*\{([\s\S]*?)\n\}\s*\n```/.exec(src);
  if (!tok) throw new Error('the theme file has no :root block in a css fence');
  const tokens = tok[1].replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim()).join('\n');
  const hint = /## Build hint([\s\S]*)$/.exec(src);
  const links = hint ? [...hint[1].matchAll(/<link\b[^>]*>/g)].map((m) => m[0]) : [];
  const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(src);
  const meta = {};
  if (head) for (const line of head[1].split('\n')) { const m = /^([a-z]+):\s*(.*)$/.exec(line.trim()); if (m) meta[m[1]] = m[2].trim(); }
  return { tokens, links, meta };
}

const DECK_CSS = `/* Hallmark deck runtime: the stage, the keys, print. Leave it alone; style slides in slides.css. */
html, body { margin: 0; overflow-x: clip; }
html { background: var(--color-paper-3); color-scheme: inherit; }
body { font-family: var(--font-body); color: var(--color-ink); -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
*, *::before, *::after { box-sizing: border-box; }
img, svg, video { display: block; max-width: 100%; }
:focus-visible { outline: 3px solid var(--color-focus); outline-offset: 3px; transition: none; }

.deck { display: grid; gap: var(--space-xl); justify-content: center; padding: var(--space-xl) 0; }
.slide {
  position: relative; width: var(--slide-w); height: var(--slide-h); overflow: hidden;
  padding: var(--margin-y) var(--margin-x); background: var(--color-paper); color: var(--color-ink);
  font-size: var(--text-body); line-height: var(--leading-body);
}
.slide h1, .slide h2, .slide h3 { margin: 0; font-family: var(--font-display); font-weight: var(--display-weight, 600); letter-spacing: var(--tracking-display, 0); line-height: var(--leading-head); overflow-wrap: break-word; min-width: 0; text-wrap: balance; }
.slide p, .slide ul, .slide ol, .slide figure, .slide blockquote { margin: 0; }
.slide p { text-wrap: pretty; }
.notes { display: none; }

@media (max-width: 1919px) { .deck:not(.is-presenting) .slide { zoom: 0.75; } }
@media (max-width: 1439px) { .deck:not(.is-presenting) .slide { zoom: 0.5; } }
@media (max-width: 959px) { .deck:not(.is-presenting) .slide { zoom: 0.333; } }
html.has-js .deck:not(.is-presenting) .slide { zoom: var(--fit-w, 1); }
html.has-js .deck:not(.is-presenting) ~ .notes-panel, html.has-js .deck:not(.is-presenting) ~ .deck-count { display: none; }

.deck.is-presenting { position: fixed; inset: 0; display: block; padding: 0; overflow: hidden; }
.deck.is-presenting .slide {
  position: absolute; left: 50%; top: 50%; zoom: 1;
  transform: translate(-50%, -50%) scale(var(--fit, 1));
  opacity: 0; visibility: hidden; transition: opacity var(--dur-short) var(--ease-out), visibility 0s linear var(--dur-short);
}
.deck.is-presenting .slide[aria-current="true"] { opacity: 1; visibility: visible; transition: opacity var(--dur-short) var(--ease-out); }
.deck.has-notes .slide { top: calc(50% - var(--notes-h, 0px) / 2); }

.notes-panel {
  position: fixed; left: 0; right: 0; bottom: 0; height: var(--notes-h, 0px); overflow: auto;
  padding: var(--space-lg) var(--space-2xl); background: var(--color-ink); color: var(--color-paper);
  font: 400 1.25rem/1.5 var(--font-body);
}
.notes-panel[hidden] { display: none; }
.deck-count { position: fixed; right: var(--space-lg); bottom: var(--space-md); font: 400 1rem/1 var(--font-body); color: var(--color-muted); }
.deck-count[hidden] { display: none; }

html.is-render .deck { gap: 0; padding: 0; }
html.is-render .slide { zoom: 1; }

@media print {
  @page { size: ${W}px ${H}px; margin: 0; }
  html { background: var(--color-paper); }
  .deck, .deck.is-presenting { position: static; display: block; gap: 0; padding: 0; }
  .deck .slide, .deck.is-presenting .slide { position: relative; left: auto; top: auto; transform: none; zoom: 1; opacity: 1; visibility: visible; break-after: page; }
  .notes-panel, .deck-count { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .deck.is-presenting .slide, .deck.is-presenting .slide[aria-current="true"] { transition: none; }
}
`;

const DECK_JS = `(() => {
  const deck = document.querySelector('.deck');
  if (!deck) return;
  const slides = [...deck.querySelectorAll(':scope > .slide')];
  const params = new URLSearchParams(location.search);
  if (params.has('render') || matchMedia('print').matches) { document.documentElement.classList.add('is-render'); return; }
  document.documentElement.classList.add('has-js');
  const panel = document.createElement('div'); panel.className = 'notes-panel'; panel.hidden = true; panel.setAttribute('aria-live', 'polite');
  const count = document.createElement('div'); count.className = 'deck-count'; count.hidden = true;
  document.body.append(panel, count);
  let i = 0;
  const fromHash = () => { const n = parseInt(location.hash.replace(/^#\\/?/, ''), 10); return Number.isFinite(n) ? Math.min(Math.max(n - 1, 0), slides.length - 1) : 0; };
  const fit = () => {
    const notesH = panel.hidden ? 0 : Math.round(innerHeight * 0.28);
    const root = document.documentElement.style;
    root.setProperty('--notes-h', notesH + 'px');
    root.setProperty('--fit', Math.min(innerWidth / ${W}, (innerHeight - notesH) / ${H}));
    root.setProperty('--fit-w', Math.min(1, (innerWidth - 32) / ${W}));
  };
  const show = (n, push) => {
    i = Math.min(Math.max(n, 0), slides.length - 1);
    slides.forEach((s, k) => { s.setAttribute('aria-current', String(k === i)); s.inert = k !== i; });
    const notes = slides[i].querySelector('.notes');
    panel.textContent = notes ? notes.textContent.trim() : 'No notes on this slide.';
    count.textContent = (i + 1) + ' / ' + slides.length;
    if (push) history.replaceState(null, '', '#' + (i + 1));
  };
  const present = (on) => {
    deck.classList.toggle('is-presenting', on);
    slides.forEach((s) => { if (!on) { s.removeAttribute('aria-current'); s.inert = false; } });
    if (on) show(i, true);
  };
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); show(i + 1, true); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); show(i - 1, true); }
    else if (k === 'Home') show(0, true);
    else if (k === 'End') show(slides.length - 1, true);
    else if (k === 'n' || k === 'N') { panel.hidden = !panel.hidden; deck.classList.toggle('has-notes', !panel.hidden); fit(); }
    else if (k === 'c' || k === 'C') count.hidden = !count.hidden;
    else if (k === 'o' || k === 'O' || k === 'Escape') present(!deck.classList.contains('is-presenting'));
    else if (k === 'f' || k === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); }
  });
  let x0 = null;
  deck.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  deck.addEventListener('pointerup', (e) => { if (x0 === null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 60 && deck.classList.contains('is-presenting')) show(i + (dx < 0 ? 1 : -1), true); });
  addEventListener('resize', fit);
  addEventListener('hashchange', () => show(fromHash(), false));
  i = fromHash(); fit(); present(true);
})();
`;

function scaffold() {
  const custom = has('custom');
  const slug = custom ? null : positional()[0];
  if (!custom && !slug) { usage(); process.exit(2); }
  if (slug && !/^[a-z0-9][a-z0-9-]*$/.test(slug)) { console.error(`"${slug}" is not a theme slug`); process.exit(2); }
  const out = resolve(flag('out', 'deck'));
  const title = flag('title', 'Untitled deck');
  const lang = flag('lang', 'en');
  let tokens = CUSTOM_TOKENS, links = [], meta = {};
  if (!custom) {
    const hm = findHallmark();
    if (!hm) { console.error('Hallmark is not installed beside this skill. Install it (npx skills add nutlope/hallmark), pass --hallmark <dir>, or set HALLMARK_DIR.'); process.exit(1); }
    const file = join(hm, 'references', 'themes', `${slug}.md`);
    if (!existsSync(file)) { console.error(`no theme at ${file}; run \`node ${join(hm, 'scripts', 'theme.mjs')} list\``); process.exit(1); }
    ({ tokens, links, meta } = themeParts(readFileSync(file, 'utf8')));
  }
  const files = ['index.html', 'tokens.css', 'deck.css', 'slides.css', 'deck.js'].map((f) => join(out, f));
  for (const f of files) if (existsSync(f) && !has('force')) { console.error(`${f} exists; pass --force to overwrite it`); process.exit(1); }
  mkdirSync(out, { recursive: true });
  const dark = (meta.paper || '').startsWith('dark');
  writeFileSync(files[1], `:root {\n  color-scheme: ${dark ? 'dark' : 'light'};\n${DECK_SCALE}\n${tokens}\n}\n`);
  writeFileSync(files[2], DECK_CSS);
  const theme = custom ? 'custom' : `${meta.name || slug} (${flag('dealt', '') ? `deal ${flag('dealt', '')}` : 'by request'})`;
  writeFileSync(files[3], `/* Hallmark deck · theme: ${theme} · arc: <arc> · setting: <live|read> · minutes: <n> · slides: <n>
 * signature: <the one slide the room remembers> · axes: ${custom ? '<paper>/<display>/<accent>' : `${(meta.paper || '').split(' ')[0]}/${(meta.display || '').split(' ')[0]}/${(meta.accent || '').split(' ')[0]}`} · v${VERSION} */
/* Hallmark deck · critique: A_ H_ D_ S_ P_ · weakest: _, <what you did about it> */

/* Slide styles go below. Colours and faces only through tokens.css; sizes from the deck scale. */
`);
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  writeFileSync(files[0], `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${links.join('\n')}${links.length ? '\n' : ''}<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="deck.css">
<link rel="stylesheet" href="slides.css">
</head>
<body>
<main class="deck" aria-label="${esc(title)}">

<section class="slide" data-kind="title" aria-label="Slide 1">
  <h1>${esc(title)}</h1>
  <aside class="notes">What you say while this slide is up.</aside>
</section>

</main>
<script src="deck.js"></script>
</body>
</html>
`);
  writeFileSync(files[4], DECK_JS);
  console.log(`wrote ${relative(process.cwd(), out) || '.'}/ index.html, tokens.css (${custom ? 'fill every FILL ME' : `${meta.name || slug} tokens plus the deck scale`}), deck.css (the runtime, leave it), slides.css (the stamp; your styles), deck.js`);
  if (links.length) console.log(`font links from the theme: ${links.length}`);
  console.log(`open ${join(out, 'index.html')}: arrows move, N shows notes, O shows every slide, F goes full screen, C shows the count.`);
}

// ---------------------------------------------------------------- lint (static)

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff]/g;
export function wordCount(text) {
  const cjk = (text.match(CJK) || []).length;
  const rest = text.replace(CJK, ' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return rest + Math.ceil(cjk / 2);
}
const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
export const textOf = (html) => decode(html.replace(/<(script|style|aside\b[^>]*class="[^"]*\bnotes\b)[\s\S]*?<\/(script|style|aside)>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export function splitSlides(html) {
  const opens = [...html.matchAll(/<section\b[^>]*\bclass="[^"]*\bslide\b[^"]*"[^>]*>/gi)];
  const end = (() => { const m = /<\/main>/i.exec(html); return m ? m.index : html.length; })();
  return opens.map((m, k) => {
    const from = m.index;
    const to = k + 1 < opens.length ? opens[k + 1].index : end;
    const body = html.slice(from + m[0].length, to).replace(/<\/section>\s*$/i, '');
    const kind = (/\bdata-kind="([^"]*)"/.exec(m[0]) || [])[1] || '';
    return { n: k + 1, open: m[0], body, kind };
  });
}

const TEMPLATE_HEADS = /^(agenda|contents|table of contents|outline|overview|today'?s agenda|thank you!?|thanks!?|questions\??|any questions\??|q ?& ?a|the end|目录|议程|提纲|谢谢!?|感谢聆听|谢谢观看|问答|有问题吗[?？]?|q&a)$/i;
const NAMED = /(?:^|[\s:,(])(white|black|red|blue|green|gray|grey|orange|yellow|purple|pink|navy|teal|silver|gold|maroon)(?=[\s;,)!]|$)/i;
const EMOJI = /\p{Extended_Pictographic}/u;

function stripRoot(css) {
  return css.replace(/(?:^|\})\s*:root(?:\[[^\]]*\])?\s*\{[^}]*\}/g, '}').replace(/@media[^{]*\{\s*:root[^{]*\{[^}]*\}\s*\}/g, '');
}

export function lintSource(html, css, opts = {}) {
  const out = [];
  const add = (code, grade, slide, msg) => out.push({ code, grade, slide, msg });
  const stamp = /\/\*\s*Hallmark deck\s*·[\s\S]*?\*\//.exec(css);
  const setting = opts.setting || (stamp && (/setting:\s*(live|read)/.exec(stamp[0]) || [])[1]) || 'live';
  const softWords = setting === 'read' ? 80 : 40;
  const hardWords = setting === 'read' ? 140 : 75;
  const waivers = new Map();
  for (const m of css.matchAll(/\/\*\s*Hallmark deck\s*·\s*waive\s+(D\d+)\s*·([^*]*)\*\//g)) {
    const reason = m[2].trim();
    if (reason.length >= 24) waivers.set(m[1], reason);
  }

  const first = css.split('/*@@FILE@@*/').filter((c) => c.trim())[0] || '';
  if (!stamp || !/^\s*(?:@charset[^;]*;\s*)?\/\*\s*Hallmark deck\s*·/.test(first)) add('D16', 'FAIL', null, 'the slides stylesheet does not open with the Hallmark deck stamp');
  else if (/<[a-z |]+>/.test(stamp[0])) add('D16', 'FAIL', null, 'the stamp still has unfilled <fields>');

  const slides = splitSlides(html);
  if (!slides.length) add('D1', 'FAIL', null, 'no <section class="slide"> inside the deck');
  let listRun = 0, kindRun = 1, noNotes = 0;
  for (const s of slides) {
    const heads = [...s.body.matchAll(/<h([12])\b[^>]*>([\s\S]*?)<\/h\1>/gi)];
    if (heads.length !== 1) add('D1', 'FAIL', s.n, heads.length ? `${heads.length} h1/h2 headings; a slide has exactly one` : 'no h1 or h2 heading; every slide has one, even a picture (it may be visually quiet)');
    const head = heads[0] ? textOf(heads[0][2]) : '';
    if (head && wordCount(head) > 14) add('D6', 'REFLEX', s.n, `headline is ${wordCount(head)} words; say the one point in 14 or fewer`);
    if (head && TEMPLATE_HEADS.test(head.replace(/[.!。！]+$/, ''))) add('D7', 'REFLEX', s.n, `"${head}" is a template slide; open on the point and close on the ask`);
    const visible = textOf(s.body);
    const words = wordCount(visible);
    if (words > hardWords) add('D2', 'FAIL', s.n, `${words} words on screen (${setting} deck, ceiling ${hardWords}); move the rest to the notes`);
    else if (words > softWords && !['quote', 'table'].includes(s.kind)) add('D3', 'REFLEX', s.n, `${words} words on screen (${setting} deck, aim under ${softWords})`);
    const lists = [...s.body.matchAll(/<(ul|ol)\b/gi)].length;
    const items = [...s.body.matchAll(/<li\b/gi)].length;
    const nested = /<li\b[^>]*>(?:(?!<\/li>)[\s\S])*<(ul|ol)\b/i.test(s.body);
    if (lists > 1 || items > 5 || nested) add('D4', 'REFLEX', s.n, `${lists} list(s), ${items} items${nested ? ', nested' : ''}; one list of at most five, never nested`);
    listRun = lists ? listRun + 1 : 0;
    if (listRun === 3) add('D5', 'REFLEX', s.n, 'three bullet slides in a row; turn one into a figure, a picture, a comparison or a statement');
    if (s.n > 1 && s.kind && s.kind === slides[s.n - 2].kind) { kindRun++; if (kindRun === 3) add('D15', 'REFLEX', s.n, `three "${s.kind}" slides in a row; vary the composition`); } else kindRun = 1;
    if (/(?:\S\s·\s\S[^<]*){2,}/.test(visible) || /\S\s[·•|]\s\S+\s[·•|]\s\S/.test(visible)) add('D11', 'FAIL', s.n, 'a meta string joined with dots or bars');
    if (EMOJI.test(visible)) add('D11', 'FAIL', s.n, 'an emoji on the slide');
    for (const img of s.body.matchAll(/<img\b[^>]*>/gi)) if (!/\balt=/.test(img[0])) add('D13', 'FAIL', s.n, 'an image without alt');
    for (const m of s.body.matchAll(/<[a-z0-9]+\b[^>]*class="[^"]*\b(eyebrow|kicker|overline|pretitle|tagline)\b/gi)) add('D10', 'FAIL', s.n, `.${m[1]} above the headline; a slide has no eyebrow`);
    if (!/<aside\b[^>]*class="[^"]*\bnotes\b[^"]*"[^>]*>\s*[^<\s]/i.test(s.body)) noNotes++;
    if (/style="[^"]*(?:#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\()/i.test(s.body)) add('D9', 'FAIL', s.n, 'a literal colour in a style attribute; use a token');
  }
  if (setting === 'live' && noNotes) add('D14', 'REFLEX', null, `${noNotes} of ${slides.length} slides have no speaker notes; a live deck carries what is said in the notes, not on the slide`);

  const body = stripRoot(css.replace(/\/\*[\s\S]*?\*\//g, ''));
  const lit = /(?:#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(|\boklab\(|\blab\(|\blch\()/i;
  for (const decl of body.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)/gi)) {
    const [prop, val] = [decl[1].toLowerCase(), decl[2]];
    if (prop.startsWith('--')) continue;
    if (lit.test(val) || (/color|background|border|fill|stroke|outline|shadow/.test(prop) && NAMED.test(' ' + val))) add('D9', 'FAIL', null, `a literal colour past the token block: ${prop}: ${val.trim().slice(0, 60)}`);
    if (prop === 'font-family' && !/var\(--font-/.test(val) && !/^\s*inherit\s*$/.test(val)) add('D9', 'FAIL', null, `font-family without a token: ${val.trim().slice(0, 60)}`);
    if (prop === 'font-size') {
      const px = /^\s*([\d.]+)px/.exec(val), rem = /^\s*([\d.]+)r?em/.exec(val);
      if ((px && Number(px[1]) < 24) || (rem && Number(rem[1]) < 1.5 && !/notes|deck-count/.test(decl.input.slice(Math.max(0, decl.index - 200), decl.index)))) add('D8', 'FAIL', null, `font-size ${val.trim()} is under 24px on a ${W} x ${H} slide`);
    }
    if (prop === 'transition' || prop === 'transition-property') {
      if (/\ball\b/.test(val)) add('D12', 'FAIL', null, 'transition: all');
      if (/\b(width|height|top|left)\b/.test(val)) add('D12', 'FAIL', null, `a transition on ${val.match(/\b(width|height|top|left)\b/)[1]}; move with transform`);
    }
  }
  for (const rule of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = rule[1].trim(), decls = rule[2];
    const headsOnly = sel.split(',').every((p) => /(^|\s|>)(h1|h2|h3|\.figure|\.display)\b[^\s]*$/.test(p.trim()));
    if (/text-transform\s*:\s*uppercase|font-variant(?:-caps)?\s*:\s*(?:all-)?small-caps/i.test(decls) && !headsOnly) add('D10', 'FAIL', null, `capitals or small caps on "${sel.slice(0, 50)}"; labels are sentence case`);
    const ls = /letter-spacing\s*:\s*([\d.]+)em/i.exec(decls);
    if (ls && Number(ls[1]) >= 0.04 && !headsOnly) add('D10', 'REFLEX', null, `tracked label on "${sel.slice(0, 50)}" (${ls[1]}em)`);
  }
  if (/(animation|transition)\s*:/.test(body) && !/prefers-reduced-motion\s*:\s*reduce/.test(css)) add('D12', 'FAIL', null, 'motion without a prefers-reduced-motion: reduce fallback');

  for (const f of out) if (f.grade === 'REFLEX' && waivers.has(f.code)) { f.grade = 'WAIVED'; f.msg += ` (waived: ${waivers.get(f.code)})`; }
  return { setting, slides: slides.length, findings: out };
}

function readDeck(file) {
  const html = readFileSync(file, 'utf8');
  const dir = dirname(file);
  const sheets = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/gi)].map((m) => (/href="([^"]+)"/.exec(m[0]) || [])[1]).filter((h) => h && !/^(https?:)?\/\//.test(h));
  const parts = [];
  for (const h of sheets) { const p = join(dir, h.split('?')[0]); if (existsSync(p)) parts.push({ name: basename(p), css: readFileSync(p, 'utf8') }); }
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) parts.push({ name: 'inline', css: m[1] });
  // tokens.css is the token block and deck.css is the runtime; both are checked for colours (deck.css), the stamp lives in slides.css.
  const authored = parts.filter((p) => p.name !== 'tokens.css');
  const css = authored.sort((a, b) => (a.name === 'slides.css' ? -1 : b.name === 'slides.css' ? 1 : 0)).map((p) => '/*@@FILE@@*/' + p.css).join('\n');
  return { html, css };
}

// ---------------------------------------------------------------- browser

async function loadBrowser() {
  const roots = [process.env.HALLMARK_PUPPETEER, process.cwd(), HERE].filter(Boolean);
  try { const { execSync } = await import('node:child_process'); roots.push(dirname(execSync('npm root -g', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim())); } catch {}
  const tryImport = async (root, n) => { try { return (await import(pathToFileURL(createRequire(join(root, 'noop.js')).resolve(n)).href)); } catch { return null; } };
  for (const root of roots) for (const n of ['puppeteer-core', 'puppeteer']) {
    const m = await tryImport(root, n);
    if (m) return { kind: 'puppeteer', lib: m.default || m };
  }
  for (const root of roots) { const m = await tryImport(root, 'playwright'); if (m) return { kind: 'playwright', lib: m.chromium ? m : m.default }; }
  return null;
}

const CHROMES = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'];

async function openDeck(file, scale) {
  const b = await loadBrowser();
  if (!b) throw new Error('needs puppeteer-core, puppeteer or playwright (local, global or HALLMARK_PUPPETEER) and Chrome; without them, open the deck and print it to PDF from the browser');
  const url = pathToFileURL(resolve(file)).href + '?render';
  if (b.kind === 'puppeteer') {
    let exe = CHROMES.find((c) => c && existsSync(c));
    if (!exe) try { exe = b.lib.executablePath(); } catch {}
    if (!exe) throw new Error('no Chrome or Chromium found; set CHROME_PATH');
    const browser = await b.lib.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport({ width: W, height: H, deviceScaleFactor: scale });
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 }).catch(() => {});
    return { page, close: () => browser.close(), pdf: (path) => page.pdf({ path, width: `${W}px`, height: `${H}px`, printBackground: true, preferCSSPageSize: true }) };
  }
  const exe = CHROMES.find((c) => c && existsSync(c));
  const browser = await b.lib.chromium.launch(exe && !process.env.HALLMARK_BUNDLED ? { executablePath: exe } : {}).catch(() => b.lib.chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: scale });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
  return { page, close: () => browser.close(), pdf: (path) => page.pdf({ path, width: `${W}px`, height: `${H}px`, printBackground: true, preferCSSPageSize: true }) };
}

async function settle(page) {
  await page.evaluate(async () => {
    document.documentElement.classList.add('is-render');
    if (document.fonts) await document.fonts.ready;
    await Promise.race([Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; }))), new Promise((r) => setTimeout(r, 6000))]);
  }).catch(() => {});
}

function renderProbe() {
  const toRGB = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true });
    return (col) => { x.clearRect(0, 0, 1, 1); x.fillStyle = '#000'; x.fillStyle = col; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  })();
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bgOf = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = toRGB(cs.backgroundColor);
      if (c[3] > 0.9) return c;
    }
    return [255, 255, 255, 1];
  };
  const out = [];
  const slides = [...document.querySelectorAll('.deck > .slide')];
  slides.forEach((s, k) => {
    const n = k + 1;
    const box = s.getBoundingClientRect();
    const seen = new Set();
    for (const el of s.querySelectorAll('*')) {
      if (el.closest('.notes')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'absolute' && el.hasAttribute('data-bleed')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const hasText = [...el.childNodes].some((t) => t.nodeType === 3 && t.textContent.trim());
      if ((r.right > box.right + 1 || r.bottom > box.bottom + 1 || r.left < box.left - 1 || r.top < box.top - 1) && (hasText || el.matches('img, svg, figure, table')) && !el.hasAttribute('data-bleed')) {
        if (!seen.has('D17')) { out.push({ code: 'D17', grade: 'FAIL', slide: n, msg: `<${el.tagName.toLowerCase()}> runs off the slide ("${(el.textContent || '').trim().slice(0, 40)}")` }); seen.add('D17'); }
      }
      if (hasText && (el.scrollHeight > el.clientHeight + 2 && /hidden|clip/.test(cs.overflowY))) {
        if (!seen.has('D17c')) { out.push({ code: 'D17', grade: 'FAIL', slide: n, msg: `text is clipped inside <${el.tagName.toLowerCase()}>` }); seen.add('D17c'); }
      }
      if (!hasText) continue;
      const px = parseFloat(cs.fontSize);
      if (px < 24 && !seen.has('D18')) { out.push({ code: 'D18', grade: 'FAIL', slide: n, msg: `${px}px text ("${el.textContent.trim().slice(0, 40)}"); nothing under 24px` }); seen.add('D18'); }
      const bg = bgOf(el);
      if (bg && !seen.has('D19')) {
        const fg = toRGB(cs.color);
        const need = px >= 48 || (px >= 36 && Number(cs.fontWeight) >= 700) ? 3 : 4.5;
        const cr = ratio(fg, bg);
        if (cr < need) { out.push({ code: 'D19', grade: 'FAIL', slide: n, msg: `contrast ${cr.toFixed(2)}:1 under ${need}:1 ("${el.textContent.trim().slice(0, 40)}")` }); seen.add('D19'); }
      }
    }
    // D20: glyph boxes of two different text runs that collide (a tight leading, a figure over its head).
    const runs = [];
    const walker = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.textContent.trim() || t.parentElement.closest('.notes')) continue;
      const cs = getComputedStyle(t.parentElement);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const range = document.createRange(); range.selectNodeContents(t);
      for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) runs.push({ el: t.parentElement, r, inset: parseFloat(cs.fontSize) * 0.12 });
    }
    for (let a = 0; a < runs.length && !seen.has('D20'); a++) for (let b = a + 1; b < runs.length; b++) {
      const A = runs[a], B = runs[b];
      if (A.el === B.el || A.el.contains(B.el) || B.el.contains(A.el)) continue;
      const pad = Math.max(A.inset, B.inset);
      const x = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left);
      const y = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
      if (x > pad && y > pad) { out.push({ code: 'D20', grade: 'FAIL', slide: n, msg: `"${A.el.textContent.trim().slice(0, 24)}" collides with "${B.el.textContent.trim().slice(0, 24)}"` }); seen.add('D20'); break; }
    }
  });
  return out;
}

async function lintRender(file) {
  const d = await openDeck(file, 1);
  try { await settle(d.page); return await d.page.evaluate(renderProbe); } finally { await d.close(); }
}

async function lint() {
  const file = positional()[0];
  if (!file || !existsSync(file)) { usage(); process.exit(2); }
  const { html, css } = readDeck(file);
  const res = lintSource(html, css, { setting: flag('setting', null) });
  if (has('render')) {
    try { res.findings.push(...await lintRender(file)); res.rendered = true; }
    catch (e) { res.findings.push({ code: 'render', grade: 'NOTE', slide: null, msg: `render tier skipped: ${e.message}` }); }
  }
  const fails = res.findings.filter((f) => f.grade === 'FAIL').length;
  const reflex = res.findings.filter((f) => f.grade === 'REFLEX').length;
  if (has('json')) console.log(JSON.stringify({ ...res, fails, reflex }, null, 1));
  else {
    for (const f of res.findings) console.log(`${f.grade.padEnd(6)} ${f.code.padEnd(4)} ${f.slide ? `slide ${String(f.slide).padStart(2)}` : 'deck    '}  ${f.msg}`);
    console.log(`\n${res.slides} slides · setting ${res.setting} · ${fails} FAIL · ${reflex} REFLEX${res.rendered ? '' : has('render') ? '' : ' · static only (add --render for overflow, size and contrast)'}`);
  }
  process.exitCode = fails ? 1 : 0;
}

// ---------------------------------------------------------------- zip and pptx

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export function zip(entries) {
  const locals = [], central = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const crc = crc32(buf);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(0, 8);
    lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0x21, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(buf.length, 18); lh.writeUInt32LE(buf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26); lh.writeUInt16LE(0, 28);
    locals.push(lh, nameBuf, buf);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10);
    ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0x21, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(buf.length, 20); ch.writeUInt32LE(buf.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28); ch.writeUInt32LE(offset, 42);
    central.push(ch, nameBuf);
    offset += 30 + nameBuf.length + buf.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const CX = 12192000, CY = 6858000;
const rels = (list) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
const THEME_XML = (name) => `${HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${name}"><a:themeElements><a:clrScheme name="${name}"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F1F1F"/></a:dk2><a:lt2><a:srgbClr val="EEEEEE"/></a:lt2><a:accent1><a:srgbClr val="4472C4"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="${name}"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="${name}"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
const EMPTY_TREE = '<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>';
const CLRMAP = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';

// slides: [{ png: Buffer, title: string, text: string, notes: string }]
export function buildPptx(slides, { title = 'Deck' } = {}) {
  const e = [];
  const n = slides.length;
  e.push({ name: '[Content_Types].xml', data: `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/notesSlides/notesSlide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`).join('')}</Types>` });
  e.push({ name: '_rels/.rels', data: `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/></Relationships>` });
  e.push({ name: 'docProps/core.xml', data: `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlEsc(title)}</dc:title><dc:creator>Hallmark PPT</dc:creator></cp:coreProperties>` });
  e.push({ name: 'docProps/app.xml', data: `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Hallmark PPT</Application><Slides>${n}</Slides><Notes>${n}</Notes></Properties>` });
  e.push({ name: 'ppt/presentation.xml', data: `${HEAD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${10 + i}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${CX}" cy="${CY}"/><p:notesSz cx="${CY}" cy="${CX}"/><p:defaultTextStyle/></p:presentation>` });
  e.push({ name: 'ppt/_rels/presentation.xml.rels', data: rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'notesMaster', 'notesMasters/notesMaster1.xml'], ['rId3', 'theme', 'theme/theme1.xml'], ...slides.map((_, i) => [`rId${10 + i}`, 'slide', `slides/slide${i + 1}.xml`])]) });
  e.push({ name: 'ppt/theme/theme1.xml', data: THEME_XML('Hallmark PPT') });
  e.push({ name: 'ppt/theme/theme2.xml', data: THEME_XML('Hallmark Notes') });
  e.push({ name: 'ppt/slideMasters/slideMaster1.xml', data: `${HEAD}<p:sldMaster ${NS}>${EMPTY_TREE}${CLRMAP}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>` });
  e.push({ name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]) });
  e.push({ name: 'ppt/slideLayouts/slideLayout1.xml', data: `${HEAD}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` });
  e.push({ name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]) });
  e.push({ name: 'ppt/notesMasters/notesMaster1.xml', data: `${HEAD}<p:notesMaster ${NS}>${EMPTY_TREE}${CLRMAP}</p:notesMaster>` });
  e.push({ name: 'ppt/notesMasters/_rels/notesMaster1.xml.rels', data: rels([['rId1', 'theme', '../theme/theme2.xml']]) });
  slides.forEach((s, i) => {
    const k = i + 1;
    e.push({ name: `ppt/media/slide${k}.png`, data: s.png });
    e.push({ name: `ppt/slides/slide${k}.xml`, data: `${HEAD}<p:sld ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:pic><p:nvPicPr><p:cNvPr id="2" name="${xmlEsc(s.title || `Slide ${k}`)}" descr="${xmlEsc(s.text || s.title || '')}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${CX}" cy="${CY}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>` });
    e.push({ name: `ppt/slides/_rels/slide${k}.xml.rels`, data: rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'image', `../media/slide${k}.png`], ['rId3', 'notesSlide', `../notesSlides/notesSlide${k}.xml`]]) });
    const paras = (s.notes || '').split(/\n+/).map((p) => p.trim()).filter(Boolean);
    const body = (paras.length ? paras : ['']).map((p) => `<a:p>${p ? `<a:r><a:rPr lang="en-US" dirty="0"/><a:t>${xmlEsc(p)}</a:t></a:r>` : '<a:endParaRPr lang="en-US"/>'}</a:p>`).join('');
    e.push({ name: `ppt/notesSlides/notesSlide${k}.xml`, data: `${HEAD}<p:notes ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="381000" y="685800"/><a:ext cx="6096000" cy="3429000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${body}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>` });
    e.push({ name: `ppt/notesSlides/_rels/notesSlide${k}.xml.rels`, data: rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${k}.xml`]]) });
  });
  return zip(e);
}

// ---------------------------------------------------------------- export

async function exportDeck() {
  const file = positional()[0];
  if (!file || !existsSync(file)) { usage(); process.exit(2); }
  let want = ['pdf', 'png', 'pptx'].filter((k) => has(k));
  if (!want.length) want = ['pdf'];
  const out = resolve(flag('out', join(dirname(file), 'export')));
  const scale = Number(flag('scale', '1')) === 2 ? 2 : 1;
  const stem = basename(dirname(resolve(file))) || 'deck';
  mkdirSync(out, { recursive: true });
  const d = await openDeck(file, scale).catch((e) => { console.error(e.message); process.exit(1); });
  const made = [];
  try {
    await settle(d.page);
    const info = await d.page.evaluate(() => [...document.querySelectorAll('.deck > .slide')].map((s) => {
      const h = s.querySelector('h1, h2');
      const notes = s.querySelector('.notes');
      const clone = s.cloneNode(true); clone.querySelectorAll('.notes, script, style').forEach((x) => x.remove());
      return { title: h ? h.textContent.replace(/\s+/g, ' ').trim() : '', text: clone.textContent.replace(/\s+/g, ' ').trim(), notes: notes ? notes.innerText || notes.textContent : '' };
    }));
    if (!info.length) throw new Error('no .deck > .slide elements to export');
    if (want.includes('png') || want.includes('pptx')) {
      const handles = await d.page.$$('.deck > .slide');
      const pngs = [];
      for (let i = 0; i < handles.length; i++) {
        const png = await handles[i].screenshot({ type: 'png' });
        pngs.push(Buffer.from(png));
        if (want.includes('png')) { const p = join(out, `slide-${String(i + 1).padStart(2, '0')}.png`); writeFileSync(p, png); made.push(p); }
      }
      if (want.includes('pptx')) {
        const title = await d.page.title();
        const p = join(out, `${stem}.pptx`);
        writeFileSync(p, buildPptx(info.map((s, i) => ({ ...s, png: pngs[i] })), { title }));
        made.push(p);
      }
    }
    if (want.includes('pdf')) { const p = join(out, `${stem}.pdf`); await d.pdf(p); made.push(p); }
  } finally { await d.close(); }
  for (const p of made) console.log(relative(process.cwd(), p).split(sep).join('/'));
  if (want.includes('pptx')) console.log('\nThe .pptx holds one full-bleed picture per slide plus the speaker notes: it presents exactly as designed, but its text is not editable in PowerPoint.');
}

// ---------------------------------------------------------------- pptx theme

export function oklchToHex(L, C, h) {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return lin.map((v) => { const c = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055; return Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0'); }).join('').toUpperCase();
}

export function tokenMap(block) {
  const map = {};
  for (const d of block.split(/;(?![^()]*\))/)) { const m = /^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(d); if (m) map[m[1]] = m[2]; }
  const resolve = (v, depth = 0) => depth > 8 ? v : v.replace(/var\((--[\w-]+)(?:,\s*([^)]*))?\)/g, (_, n, fb) => map[n] !== undefined ? resolve(map[n], depth + 1) : (fb || ''));
  for (const k of Object.keys(map)) map[k] = resolve(map[k]);
  return map;
}

const hexOf = (v) => { const m = /oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/.exec(v || ''); if (!m) return null; return oklchToHex(Number(m[1]) / (m[2] ? 100 : 1), Number(m[3]), Number(m[4])); };
const firstFace = (v) => (/^\s*["']?([^"',]+)["']?/.exec(v || '') || [])[1]?.trim() || null;

export function pptxTheme(src, slug) {
  const { tokens, meta } = themeParts(src);
  const t = tokenMap(tokens);
  const pick = (...names) => { for (const n of names) { const h = hexOf(t[n]); if (h) return h; } return null; };
  const colors = {
    dk1: pick('--color-ink'), lt1: pick('--color-paper'), dk2: pick('--color-ink-2', '--color-ink'), lt2: pick('--color-paper-2', '--color-paper'),
    accent1: pick('--color-accent'), accent2: pick('--color-accent-2', '--color-focus', '--color-accent'), accent3: pick('--color-muted'),
    accent4: pick('--color-rule-2', '--color-rule'), accent5: pick('--color-paper-3', '--color-paper-2'), accent6: pick('--color-ink-2', '--color-ink'),
    hlink: pick('--color-accent-2', '--color-focus', '--color-accent'), folHlink: pick('--color-muted'),
  };
  for (const [k, v] of Object.entries(colors)) if (!v) throw new Error(`theme ${slug} has no OKLCH value for ${k}`);
  const head = firstFace(t['--font-display']), body = firstFace(t['--font-body']) || head;
  const serif = /serif|slab|blackletter/.test((meta.display || '').split(' ')[0]) && !/sans/.test((meta.display || '').split(' ')[0]);
  return {
    name: meta.name || slug, headFontFace: head, bodyFontFace: body,
    safeHeadFontFace: serif ? 'Cambria' : 'Calibri', safeBodyFontFace: 'Calibri',
    colors, posture: meta.posture || null, photo: meta.photo || null,
  };
}

function pptxThemeCmd() {
  const slug = positional()[0];
  if (!slug || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) { usage(); process.exit(2); }
  const hm = findHallmark();
  if (!hm) { console.error('Hallmark themes not found; run `deck.mjs locate`'); process.exit(1); }
  const file = join(hm, 'references', 'themes', `${slug}.md`);
  if (!existsSync(file)) { console.error(`no theme at ${file}`); process.exit(1); }
  const json = JSON.stringify(pptxTheme(readFileSync(file, 'utf8'), slug), null, 1);
  if (flag('out')) { writeFileSync(flag('out'), json + '\n'); console.log(`wrote ${flag('out')}`); } else console.log(json);
}

// ---------------------------------------------------------------- pack

const HALLMARK_PARTS = ['LICENSE', 'scripts/theme.mjs', 'scripts/photos.json', 'scripts/capture.mjs', 'references/themes/index.json', 'references/data-viz.md', 'references/imagery.md', 'references/brand-truth.md', 'references/direction.md', 'references/texture.md', 'references/fonts.md'];

function walk(dir, skip) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (skip(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) out.push(...walk(p, skip)); else out.push(p);
  }
  return out;
}

export function packFiles({ hallmark, pictures = true }) {
  const files = [];
  const skip = (n) => n === 'node_modules' || n === '__pycache__' || n === '.DS_Store' || n === 'dist' || n === 'hallmark' || n.endsWith('.test.mjs');
  for (const f of walk(SKILL, skip)) files.push({ name: 'ppt/' + relative(SKILL, f).split(sep).join('/'), from: f });
  const themes = readdirSync(join(hallmark, 'references', 'themes')).filter((f) => (f.endsWith('.md') && f !== 'README.md') || (pictures && f.endsWith('.jpg')));
  const parts = [...HALLMARK_PARTS, ...themes.map((f) => `references/themes/${f}`)];
  for (const p of parts) { const from = join(hallmark, ...p.split('/')); if (existsSync(from)) files.push({ name: `ppt/hallmark/${p}`, from }); }
  return files;
}

function pack() {
  const hm = findHallmark();
  if (!hm) { console.error('Hallmark not found; run `deck.mjs locate`'); process.exit(1); }
  if (resolve(hm) === resolve(join(SKILL, 'hallmark'))) { console.error('this copy is already packed'); process.exit(1); }
  const out = resolve(flag('out', 'dist'));
  const files = packFiles({ hallmark: hm, pictures: !has('no-pictures') });
  const dir = join(out, 'ppt');
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  for (const f of files) { const to = join(out, ...f.name.split('/')); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, readFileSync(f.from)); }
  const z = join(out, 'ppt.zip');
  writeFileSync(z, zip(files.map((f) => ({ name: f.name, data: readFileSync(f.from) }))));
  console.log(`${relative(process.cwd(), dir) || dir}/ (${files.length} files) and ${relative(process.cwd(), z)} (${(statSync(z).size / 1048576).toFixed(1)} MB)`);
  console.log('Install: copy the ppt folder into ~/.claude/skills/ (or the project\'s .claude/skills/), or upload ppt.zip as a skill in Claude settings.');
}

// ---------------------------------------------------------------- main

const isMain = (() => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (isMain) {
  const cmd = argv[0];
  if (cmd === 'locate') { const hm = findHallmark(); if (!hm) { console.error('Hallmark not found beside this skill; install it or set HALLMARK_DIR'); process.exit(1); } console.log(hm); }
  else if (cmd === 'scaffold') scaffold();
  else if (cmd === 'pptx-theme') pptxThemeCmd();
  else if (cmd === 'pack') pack();
  else if (cmd === 'lint') await lint();
  else if (cmd === 'export') await exportDeck();
  else { usage(); process.exit(cmd ? 2 : 0); }
}
