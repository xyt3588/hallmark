import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync, symlinkSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { wordCount, textOf, splitSlides, lintSource, crc32, zip, buildPptx, themeParts, findHallmark, oklchToHex, tokenMap, pptxTheme, packFiles } from './deck.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DECK = join(HERE, 'deck.mjs');
const HALLMARK = join(HERE, '..', '..', 'hallmark');
const run = (args, cwd) => spawnSync(process.execPath, [DECK, ...args], { cwd, encoding: 'utf8', env: { ...process.env, HALLMARK_DIR: HALLMARK } });

const STAMP = `/* Hallmark deck · theme: Coral (by request) · arc: problem to proof · setting: live · minutes: 5 · slides: 2
 * signature: the figure on slide 2 · axes: light/grotesk-sans/warm · v1.0.0 */
/* Hallmark deck · critique: A4 H4 D4 S4 P4 · weakest: P, one fact only */
`;
const deck = (slides) => `<main class="deck">${slides.join('\n')}</main>`;
const slide = (inner, kind = 'statement') => `<section class="slide" data-kind="${kind}">${inner}<aside class="notes">Said aloud.</aside></section>`;
const codes = (r) => r.findings.map((f) => `${f.grade} ${f.code}`);

test('wordCount counts Latin words and two CJK characters as one word', () => {
  assert.equal(wordCount('Late invoices are a writing problem'), 6);
  assert.equal(wordCount('发票该自己去催款'), 4);
  assert.equal(wordCount('导入 CSV 到第一封催款信'), 1 + 5);
  assert.equal(wordCount(' - · '), 0);
});

test('textOf drops notes, scripts and tags', () => {
  assert.equal(textOf('<h2>One <em>point</em></h2><aside class="notes">not counted</aside><script>x()</script>'), 'One point');
});

test('splitSlides finds each slide and its kind', () => {
  const s = splitSlides(deck([slide('<h2>A</h2>', 'title'), slide('<h2>B</h2>', 'figure')]));
  assert.deepEqual(s.map((x) => [x.n, x.kind]), [[1, 'title'], [2, 'figure']]);
});

test('a clean deck passes', () => {
  const r = lintSource(deck([slide('<h1>Invoices should chase themselves</h1>', 'title'), slide('<h2>Four emails per late invoice</h2>')]), STAMP + '.slide h2 { font-size: var(--text-section); color: var(--color-ink); }');
  assert.deepEqual(codes(r), []);
});

test('the Floor fires on the usual slide slop', () => {
  const bad = deck([
    slide('<p class="eyebrow">Q3</p><h2>Results</h2><h2>And more</h2>'),
    slide('<p>No heading here</p>'),
    slide(`<h2>Too many words</h2><p>${'word '.repeat(90)}</p>`),
    slide('<h2>Status 🚀</h2><img src="a.png">'),
  ]);
  const css = `.label { text-transform: uppercase; color: #333; font-size: 14px; font-family: Arial; transition: all 0.2s; }`;
  const r = lintSource(bad, css);
  const c = codes(r);
  for (const want of ['FAIL D16', 'FAIL D1', 'FAIL D10', 'FAIL D2', 'FAIL D11', 'FAIL D13', 'FAIL D9', 'FAIL D8', 'FAIL D12']) assert.ok(c.includes(want), `${want} in ${c.join(', ')}`);
});

test('capitals on headings are a theme material, on labels they fail', () => {
  const html = deck([slide('<h2>Ships on Friday at noon</h2>')]);
  assert.ok(!codes(lintSource(html, STAMP + 'h1, h2 { text-transform: uppercase; }')).includes('FAIL D10'));
  assert.ok(codes(lintSource(html, STAMP + '.tag { text-transform: uppercase; }')).includes('FAIL D10'));
});

test('reflexes fire, and a waiver with a real reason holds', () => {
  const list = (h) => slide(`<h2>${h}</h2><ul><li>a</li><li>b</li></ul>`, 'list');
  const html = deck([slide('<h2>Agenda</h2>', 'list'), list('First thing we learned'), list('Second thing we learned')]);
  const r = lintSource(html, STAMP);
  assert.ok(codes(r).includes('REFLEX D7'));
  assert.ok(codes(r).includes('REFLEX D15'));
  const waived = lintSource(html, STAMP + '/* Hallmark deck · waive D15 · the three lessons are read aloud as one checklist */\n');
  assert.ok(codes(waived).includes('WAIVED D15'));
  const short = lintSource(html, STAMP + '/* Hallmark deck · waive D15 · because */\n');
  assert.ok(codes(short).includes('REFLEX D15'));
});

test('a read deck allows more words; a live deck asks for notes', () => {
  const words = `<p>${'word '.repeat(60)}</p>`;
  const html = `<main class="deck"><section class="slide"><h2>Dense but read alone</h2>${words}</section></main>`;
  assert.ok(codes(lintSource(html, STAMP)).includes('REFLEX D3'));
  assert.ok(codes(lintSource(html, STAMP)).includes('REFLEX D14'));
  const read = lintSource(html, STAMP.replace('setting: live', 'setting: read'));
  assert.equal(read.setting, 'read');
  assert.ok(!codes(read).includes('REFLEX D3') && !codes(read).includes('REFLEX D14'));
});

test('an unfilled stamp fails', () => {
  assert.ok(codes(lintSource(deck([slide('<h2>One claim here</h2>')]), '/* Hallmark deck · theme: x · arc: <arc> */')).includes('FAIL D16'));
});

test('crc32 matches the standard check value', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
});

test('zip writes a central directory that lists every entry', () => {
  const z = zip([{ name: 'a.txt', data: 'hello' }, { name: 'b/c.xml', data: '<x/>' }]);
  const end = z.length - 22;
  assert.equal(z.readUInt32LE(end), 0x06054b50);
  assert.equal(z.readUInt16LE(end + 10), 2);
  assert.ok(z.includes(Buffer.from('b/c.xml')));
});

test('buildPptx packs one picture and one notes page per slide', () => {
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  const z = buildPptx([{ png, title: 'One', text: 'One', notes: 'Say this & that' }, { png, title: 'Two', text: 'Two', notes: '' }], { title: 'T' });
  const s = z.toString('latin1');
  for (const part of ['ppt/presentation.xml', 'ppt/slides/slide2.xml', 'ppt/notesSlides/notesSlide1.xml', 'ppt/media/slide1.png', '[Content_Types].xml']) assert.ok(s.includes(part), part);
  assert.ok(s.includes('Say this &amp; that'));
  assert.equal(z.readUInt16LE(z.length - 22 + 10), 14 + 2 * 5);
});

test('themeParts reads a Hallmark theme', { skip: !existsSync(join(HALLMARK, 'references', 'themes', 'coral.md')) }, () => {
  const t = themeParts(readFileSync(join(HALLMARK, 'references', 'themes', 'coral.md'), 'utf8'));
  assert.match(t.tokens, /--color-paper:/);
  assert.equal(t.meta.slug, 'coral');
  assert.ok(t.links.length >= 1);
  assert.equal(findHallmark(HALLMARK), HALLMARK);
});

test('scaffold writes a deck that passes once the stamp is filled', { skip: !existsSync(HALLMARK) }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'deck-'));
  try {
    const r = run(['scaffold', 'coral', '--out', 'd', '--title', 'A <test> deck'], dir);
    assert.equal(r.status, 0, r.stderr);
    for (const f of ['index.html', 'tokens.css', 'deck.css', 'slides.css', 'deck.js']) assert.ok(existsSync(join(dir, 'd', f)), f);
    assert.match(readFileSync(join(dir, 'd', 'index.html'), 'utf8'), /A &lt;test> deck/);
    assert.equal(run(['scaffold', 'coral', '--out', 'd'], dir).status, 1);
    const lintBefore = run(['lint', 'd/index.html', '--json'], dir);
    assert.equal(lintBefore.status, 1);
    assert.ok(JSON.parse(lintBefore.stdout).findings.some((f) => f.code === 'D16'));
    const css = join(dir, 'd', 'slides.css');
    writeFileSync(css, readFileSync(css, 'utf8').replace(/<[^>]+>/g, 'x').replace(/_/g, '4'));
    const lintAfter = run(['lint', 'd/index.html', '--json'], dir);
    assert.equal(lintAfter.status, 0, lintAfter.stdout);
    assert.equal(run(['scaffold', 'not-a-theme', '--out', 'e'], dir).status, 1);
    assert.equal(run(['scaffold', '../x', '--out', 'e'], dir).status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// Browser test: set HALLMARK_TEST_CHROME (and have puppeteer-core, puppeteer or playwright) to run it.
test('the render tier catches overflow and colliding text', { skip: !process.env.HALLMARK_TEST_CHROME || !existsSync(HALLMARK) }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'deck-'));
  try {
    assert.equal(run(['scaffold', 'coral', '--out', 'd'], dir).status, 0);
    const css = join(dir, 'd', 'slides.css');
    writeFileSync(css, STAMP + '.big { font-size: var(--text-figure); line-height: 0.6; }\n.wide { width: 2400px; }\n');
    writeFileSync(join(dir, 'd', 'index.html'), readFileSync(join(dir, 'd', 'index.html'), 'utf8').replace(/<section[\s\S]*<\/section>/, [
      slide('<p class="big">2 min</p><h2 class="big">Setup time</h2>', 'figure'),
      slide('<h2>Wide</h2><p class="wide">This line is wider than the slide itself</p>', 'picture'),
    ].join('\n')));
    const r = run(['lint', 'd/index.html', '--render', '--json'], dir);
    const found = JSON.parse(r.stdout).findings.map((f) => `${f.code}@${f.slide}`);
    assert.ok(found.includes('D20@1'), found.join(', '));
    assert.ok(found.includes('D17@2'), found.join(', '));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('oklchToHex lands on the sRGB primaries and the ends of the scale', () => {
  assert.equal(oklchToHex(1, 0, 0), 'FFFFFF');
  assert.equal(oklchToHex(0, 0, 0), '000000');
  assert.equal(oklchToHex(0.627955, 0.257683, 29.2339), 'FF0000');
  assert.equal(oklchToHex(0.519752, 0.180904, 142.4953), '008000');
});

test('tokenMap resolves var() references between tokens', () => {
  const t = tokenMap('  --font-display: "General Sans", sans-serif; --font-body: var(--font-display);\n  --a: var(--missing, 4px);');
  assert.equal(t['--font-body'], '"General Sans", sans-serif');
  assert.equal(t['--a'], '4px');
});

test('every Hallmark theme becomes a pptx theme with twelve hex colours', { skip: !existsSync(HALLMARK) }, () => {
  const dir = join(HALLMARK, 'references', 'themes');
  const slugs = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').map((f) => f.slice(0, -3));
  assert.ok(slugs.length > 10);
  for (const slug of slugs) {
    const t = pptxTheme(readFileSync(join(dir, `${slug}.md`), 'utf8'), slug);
    assert.equal(Object.keys(t.colors).length, 12, slug);
    for (const v of Object.values(t.colors)) assert.match(v, /^[0-9A-F]{6}$/, slug);
    assert.ok(t.headFontFace && !/var\(/.test(t.bodyFontFace), slug);
  }
});

test('pack carries the skill and the Hallmark parts it reads, not the tests', { skip: !existsSync(HALLMARK) }, () => {
  const names = packFiles({ hallmark: HALLMARK, pictures: false }).map((f) => f.name);
  for (const want of ['ppt/SKILL.md', 'ppt/scripts/deck.mjs', 'ppt/scripts/pptx/apply_theme.cjs', 'ppt/hallmark/scripts/theme.mjs', 'ppt/hallmark/references/themes/index.json', 'ppt/hallmark/references/themes/coral.md']) assert.ok(names.includes(want), want);
  assert.ok(!names.some((n) => n.endsWith('.test.mjs') || n.endsWith('.jpg') || n.includes('__pycache__')));
});

test('deck.mjs runs when called through a symlinked skill folder', { skip: process.platform === 'win32' || !existsSync(HALLMARK) }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'deck-'));
  try {
    symlinkSync(join(HERE, '..'), join(dir, 'ppt'));
    const r = spawnSync(process.execPath, [join(dir, 'ppt', 'scripts', 'deck.mjs'), 'locate'], { encoding: 'utf8', env: { ...process.env, HALLMARK_DIR: '' } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /hallmark/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
