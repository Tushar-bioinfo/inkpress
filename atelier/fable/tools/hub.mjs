#!/usr/bin/env node
// Fable hub generator: node tools/hub.mjs  ->  writes ../index.html (relative links only, no network).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (p) => path.join(ROOT, p);
const exists = (p) => fs.existsSync(rel(p));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const warnings = [];

// ---- PNG size from header (so width/height are right and layout does not shift) ----
function pngSize(p) {
  try {
    const fd = fs.openSync(rel(p), 'r');
    const b = Buffer.alloc(24);
    fs.readSync(fd, b, 0, 24, 0);
    fs.closeSync(fd);
    if (b.toString('latin1', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  } catch (e) { /* fall through */ }
  return [1920, 1080];
}

// ---- step titles: try loading the lesson with a stub, fall back to regex on title: strings ----
function titlesFromRegex(src) {
  const out = [];
  const re = /\bid:\s*'[^']*'\s*,\s*title:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;
  let m;
  while ((m = re.exec(src))) {
    const raw = m[1] !== undefined ? m[1] : m[2];
    out.push(raw.replace(/\\(['"\\])/g, '$1'));
  }
  return out;
}
function stepTitles(lesson) {
  const file = `lessons/${lesson}.js`;
  if (!exists(file)) { warnings.push(`missing ${file}`); return []; }
  const src = fs.readFileSync(rel(file), 'utf8');
  const t = titlesFromRegex(src);
  if (t.length !== 8) warnings.push(`${lesson}: found ${t.length} step titles, expected 8`);
  return t;
}

const LESSONS = [
  { id: 'least-squares', q: 'Which line fits best?', topic: 'Least squares', blurb: 'Six dots, two candidate lines. Square each miss, add the squares, and find the bottom of the bowl.' },
  { id: 'softmax', q: 'How does a model pick the next word?', topic: 'Softmax', blurb: 'Three words, three scores. Grow each score on a curve, stack the heights, divide by the stack.' },
  { id: 'dogma', q: 'How does DNA become a protein?', topic: 'Central dogma', blurb: 'Copy DNA into RNA, read it in threes, look each three up, and link the beads. Then change one letter.' },
];

const directions = JSON.parse(fs.readFileSync(rel('gallery/directions.json'), 'utf8'));

// ---- html builders ----
function img(src, alt, { eager = false } = {}) {
  const [w, h] = pngSize(src);
  const miss = !exists(src);
  if (miss) warnings.push(`missing image ${src}`);
  return `<span class="frame${miss ? ' miss' : ''}"><img src="${esc(src)}" alt="${esc(alt)}" width="${w}" height="${h}"${eager ? '' : ' loading="lazy" decoding="async"'}><span class="tile" aria-hidden="true">not rendered yet</span></span>`;
}

function thumbBtn({ group, idx, total, src, srcNight, alt, cap, label, badge }) {
  const [w, h] = [0, 0];
  void w; void h;
  return `<button type="button" class="thumb" data-group="${esc(group)}" data-i="${idx}" data-src="${esc(src)}"${srcNight ? ` data-src-night="${esc(srcNight)}"` : ''} data-cap="${esc(cap)}" aria-label="${esc(label)}">${img(src, alt)}${badge ? `<span class="badge">${esc(badge)}</span>` : ''}</button>`;
}

function lessonCard(L) {
  const titles = stepTitles(L.id);
  const day = (n) => `out/lesson-${L.id}-press-s${n}.png`;
  const night = (n) => `out/lesson-${L.id}-pressnight-s${n}.png`;
  const group = `lesson-${L.id}`;
  const ttl = (n) => titles[n - 1] || `step ${n}`;
  const thumbs = [];
  for (let n = 1; n <= 8; n++) {
    thumbs.push(thumbBtn({
      group, idx: n - 1, total: 8, src: day(n), srcNight: night(n),
      alt: `${L.q} step ${n}`,
      cap: `step ${n} / 8 · ${ttl(n)}`,
      label: `Step ${n} of 8: ${ttl(n)}. Open large.`,
      badge: String(n),
    }));
  }
  return `
<article class="card" data-lesson="${esc(L.id)}" data-theme="press">
  <div class="card-main">
    <button type="button" class="hero" data-group="${esc(group)}" data-i="0" data-src="${esc(day(1))}" data-src-night="${esc(night(1))}" data-cap="step 1 / 8 · ${esc(ttl(1))}" aria-label="Open step 1 large: ${esc(ttl(1))}">${img(day(1), `${L.q} step 1`, { eager: true })}</button>
    <div class="card-side">
      <p class="eyebrow">${esc(L.topic)}</p>
      <h3>${esc(L.q)}</h3>
      <p class="blurb">${esc(L.blurb)}</p>
      <div class="row" role="group" aria-label="Still theme for ${esc(L.q)}">
        <span class="lbl">Stills</span>
        <button type="button" class="seg" data-theme-set="press" aria-pressed="true">Day</button>
        <button type="button" class="seg" data-theme-set="pressnight" aria-pressed="false">Night</button>
      </div>
      <div class="row btns">
        <a class="btn primary" href="dist/${esc(L.id)}.html">Open the lesson</a>
        <a class="btn" data-live href="lesson.html?l=${esc(L.id)}&amp;t=press&amp;s=1">Open live player</a>
      </div>
      <p class="note">Arrow keys step. The slider step is live: drag it.</p>
    </div>
  </div>
  <div class="strip" role="group" aria-label="Steps of ${esc(L.q)}">${thumbs.join('')}</div>
</article>`;
}

function pageRow(label, theme, id) {
  const group = `house-${theme}`;
  const items = [1, 2, 3].map((n) => thumbBtn({
    group, idx: n - 1, total: 3, src: `out/${id}-p${n}.png`,
    alt: `Fable Press ${theme} page ${n}`,
    cap: `Fable Press · ${theme} · page ${n} / 3`,
    label: `Fable Press ${theme}, page ${n} of 3. Open large.`,
    badge: String(n),
  }));
  return `<div class="pagerow"><h3>${esc(label)}</h3><div class="three">${items.join('')}</div></div>`;
}

function directionRow(d) {
  const group = `dir-${d.id}`;
  const items = [1, 2, 3].map((n) => thumbBtn({
    group, idx: n - 1, total: 3, src: `out/${d.id}-p${n}.png`,
    alt: `${d.name} page ${n}`,
    cap: `${d.letter} · ${d.name} · page ${n} / 3`,
    label: `${d.name}, page ${n} of 3. Open large.`,
    badge: String(n),
  }));
  return `
<li class="dir">
  <div class="dir-info">
    <p class="letter">${esc(d.letter)}</p>
    <div><h3>${esc(d.name)} <span class="fam">${esc(d.family)}</span></h3>
    <p>${esc(d.idea)}</p></div>
  </div>
  <div class="three">${items.join('')}</div>
</li>`;
}

const box = [
  ['kernel/fable.js', 'The engine: stage, pens, fills, textures, text, lint.'],
  ['kernel/kit.js', 'Reusable drawing parts built on the engine.'],
  ['kernel/bio.js', 'Biology parts: strands, beads, code book.'],
  ['kernel/lesson.js', 'The step player: stages, slider, keys.'],
  ['API.md', 'Every function the engine exposes.'],
  ['LESSON.md', 'How to write a lesson file.'],
  ['ROUND2.md', 'The Fable Press house look and the three lessons.'],
  ['BRIEF.md', 'The eight laws every page must obey.'],
];
const cmds = [
  ['node tools/render.mjs --all', 'Re-render every round-1 page into out/.'],
  ['node tools/render-lesson.mjs <lesson>:<theme> --sheet', 'Re-render one lesson in one theme, plus a contact sheet.'],
  ['node tools/bundle.mjs <lesson>', 'Pack one lesson into a single file in dist/.'],
];
for (const [f] of box) if (!exists(f)) warnings.push(`missing ${f}`);
for (const f of ['dist/least-squares.html', 'dist/softmax.html', 'dist/dogma.html', 'lesson.html', 'gallery/fable-directions.html']) if (!exists(f)) warnings.push(`missing ${f}`);

const CSS = `
:root{--bg:#17141f;--panel:#201c2b;--panel2:#2a2538;--line:#3a3450;--text:#ece7f5;--mute:#a9a2bb;--accent:#c8aef4;--accent-ink:#1b1426;--gut:16px}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;overflow-x:hidden}
.wrap{max-width:1700px;margin:0 auto;padding:0 var(--gut) 64px}
@media(min-width:700px){.wrap{padding-left:32px;padding-right:32px}}
header.top{padding:40px 0 8px}
h1{margin:0 0 8px;font-size:clamp(2.4rem,6vw,4rem);line-height:1.05;letter-spacing:-.02em}
h1 span{color:var(--accent)}
.lede{margin:0;color:var(--mute);font-size:clamp(1rem,2vw,1.25rem);max-width:80ch}
ul.jump{display:flex;flex-wrap:wrap;gap:8px 18px;margin:20px 0 0;padding:0;list-style:none}
a{color:var(--accent)}
section{margin-top:56px}
h2{margin:0 0 16px;font-size:clamp(1.4rem,3vw,2rem);letter-spacing:-.01em;padding-bottom:10px;border-bottom:1px solid var(--line)}
h3{margin:0;font-size:1.15rem}
.sec-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 24px;margin-bottom:16px}
.sec-head h2{margin:0;border:0;padding:0}
.sec-intro{margin:0 0 16px;color:var(--mute)}
:focus-visible{outline:3px solid var(--accent);outline-offset:3px;border-radius:4px}
button{font:inherit;color:inherit;cursor:pointer}
/* image frames */
.frame{display:block;position:relative;aspect-ratio:16/9;background:var(--panel2);border-radius:6px;overflow:hidden}
.frame img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover}
.frame .tile{display:none;position:absolute;inset:0;align-items:center;justify-content:center;text-align:center;padding:8px;color:var(--mute);font-size:.85rem;background:repeating-linear-gradient(135deg,#252032 0 10px,#2a2538 10px 20px)}
.frame.miss img{visibility:hidden}
.frame.miss .tile{display:flex}
/* lesson cards */
.cards{display:grid;gap:28px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px}
@media(min-width:700px){.card{padding:20px}}
.card-main{display:grid;gap:16px;grid-template-columns:1fr}
@media(min-width:1000px){.card-main{grid-template-columns:minmax(0,1.8fr) minmax(280px,1fr);gap:24px}}
.hero{display:block;width:100%;padding:0;border:2px solid transparent;background:none;border-radius:8px;align-self:start}
.hero:hover{border-color:var(--accent)}
.card-side{display:flex;flex-direction:column;gap:14px;align-self:center}
.eyebrow{margin:0;color:var(--accent);font-size:.8rem;letter-spacing:.12em;text-transform:uppercase}
.card-side h3{font-size:clamp(1.4rem,2.6vw,2rem);line-height:1.15;letter-spacing:-.01em}
.blurb{margin:0;color:var(--mute)}
.row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.lbl{color:var(--mute);font-size:.85rem;margin-right:4px}
.seg{padding:8px 16px;min-height:40px;background:var(--panel2);border:1px solid var(--line);border-radius:8px}
.seg[aria-pressed=true]{background:var(--accent);color:var(--accent-ink);border-color:var(--accent);font-weight:600}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 18px;border-radius:8px;border:1px solid var(--accent);color:var(--accent);text-decoration:none;font-weight:600;background:transparent}
.btn:hover{background:#2c2440}
.btn.primary{background:var(--accent);color:var(--accent-ink)}
.btn.primary:hover{background:#d8c4f8}
.note{margin:0;color:var(--mute);font-size:.9rem}
.strip{display:grid;gap:8px;grid-template-columns:repeat(4,1fr);margin-top:16px}
@media(min-width:700px){.strip{grid-template-columns:repeat(8,1fr)}}
.thumb{position:relative;display:block;padding:0;border:2px solid transparent;border-radius:8px;background:none;min-width:0}
.thumb:hover{border-color:var(--accent)}
.badge{position:absolute;left:6px;bottom:6px;min-width:22px;padding:1px 6px;border-radius:5px;background:rgba(23,20,31,.82);color:var(--text);font-size:.75rem;line-height:1.5;text-align:center}
/* page rows */
.pagerow+.pagerow{margin-top:24px}
.pagerow h3{margin-bottom:10px}
.three{display:grid;gap:12px;grid-template-columns:repeat(3,minmax(0,1fr))}
@media(max-width:520px){.three{gap:6px}}
/* directions */
.dirs{list-style:none;margin:0;padding:0;display:grid;gap:14px}
.dir{display:grid;gap:12px;padding:14px;background:var(--panel);border:1px solid var(--line);border-radius:12px;grid-template-columns:1fr;align-items:center}
@media(min-width:1000px){.dir{grid-template-columns:minmax(260px,.9fr) minmax(0,2.4fr);gap:24px}}
.dir-info{display:flex;gap:14px;align-items:flex-start}
.letter{margin:0;flex:none;width:44px;height:44px;border-radius:50%;background:var(--accent);color:var(--accent-ink);font-weight:800;font-size:1.3rem;display:flex;align-items:center;justify-content:center}
.dir-info p{margin:4px 0 0;color:var(--mute);font-size:.95rem}
.dir-info .letter{margin:0;color:var(--accent-ink)}
.fam{display:inline-block;margin-left:6px;color:var(--mute);font-size:.75rem;font-weight:400;letter-spacing:.08em;text-transform:uppercase}
/* box */
.box{display:grid;gap:24px;grid-template-columns:1fr}
@media(min-width:900px){.box{grid-template-columns:1fr 1fr}}
.box ul{margin:0;padding:0;list-style:none;display:grid;gap:6px}
.box li{display:flex;flex-wrap:wrap;gap:2px 12px}
.box li a{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:.95rem}
.box li span,.cmd span{color:var(--mute);font-size:.9rem}
.box h3{margin-bottom:10px}
.cmd{display:block;margin-bottom:10px}
code{display:block;padding:8px 12px;background:var(--panel);border:1px solid var(--line);border-radius:8px;font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:.9rem;overflow-wrap:anywhere;white-space:pre-wrap}
/* lightbox */
dialog{border:0;padding:0;background:transparent;color:var(--text);max-width:100vw;max-height:100vh;width:100vw;height:100vh;overflow:hidden}
dialog::backdrop{background:rgba(10,8,15,.92)}
.lb{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;width:100%;height:100%;padding:12px}
.lb-stage{position:relative;display:flex;align-items:center;justify-content:center;max-width:100%;min-height:0;flex:1;width:100%}
.lb-stage img{max-width:100%;max-height:calc(100vh - 110px);width:auto;height:auto;border-radius:6px;display:block;background:var(--panel2)}
.lb-stage.miss img{display:none}
.lb-miss{display:none;width:min(80vw,960px);aspect-ratio:16/9;align-items:center;justify-content:center;color:var(--mute);background:repeating-linear-gradient(135deg,#252032 0 10px,#2a2538 10px 20px);border-radius:6px}
.lb-stage.miss .lb-miss{display:flex}
.lb-bar{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;width:100%}
.lb-cap{margin:0;font-size:1.05rem;text-align:center;flex:1 1 220px;order:0}
.lb-bar .btn{min-height:44px;background:var(--panel2)}
@media(prefers-reduced-motion:no-preference){.btn,.thumb,.hero{transition:background .15s,border-color .15s}}
`;

const JS = `
(function () {
  var dlg = document.getElementById('lb');
  var img = document.getElementById('lb-img');
  var stage = document.getElementById('lb-stage');
  var cap = document.getElementById('lb-cap');
  var group = [], idx = 0, opener = null;

  function themeOf(btn) {
    var card = btn.closest('[data-theme]');
    return card ? card.getAttribute('data-theme') : 'press';
  }
  function srcOf(btn) {
    return (themeOf(btn) === 'pressnight' && btn.dataset.srcNight) ? btn.dataset.srcNight : btn.dataset.src;
  }
  function capOf(btn) {
    var c = btn.dataset.cap;
    if (btn.dataset.srcNight && themeOf(btn) === 'pressnight') c += ' · night';
    return c;
  }
  function show(i) {
    var n = group.length;
    idx = (i + n) % n;
    var b = group[idx];
    stage.classList.remove('miss');
    img.alt = b.dataset.cap;
    img.src = srcOf(b);
    cap.textContent = capOf(b);
    // warm neighbours
    [idx + 1, idx - 1].forEach(function (j) { var p = new Image(); p.src = srcOf(group[(j + n) % n]); });
  }
  function open(btn) {
    opener = btn;
    var g = btn.dataset.group;
    group = Array.prototype.filter.call(document.querySelectorAll('.thumb[data-group="' + g + '"]'), function (x) { return x.dataset.i !== undefined; });
    if (!group.length) group = [btn];
    var start = group.indexOf(btn);
    if (start < 0) start = parseInt(btn.dataset.i, 10) || 0;
    show(start);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    document.getElementById('lb-close').focus();
  }
  function close() {
    if (dlg.close) dlg.close(); else dlg.removeAttribute('open');
  }
  dlg.addEventListener('close', function () { if (opener) opener.focus(); });
  img.addEventListener('error', function () { stage.classList.add('miss'); });
  img.addEventListener('load', function () { stage.classList.remove('miss'); });
  document.getElementById('lb-prev').addEventListener('click', function () { show(idx - 1); });
  document.getElementById('lb-next').addEventListener('click', function () { show(idx + 1); });
  document.getElementById('lb-close').addEventListener('click', close);
  dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.classList.contains('lb') || e.target === stage) close(); });
  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); show(idx + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); show(idx - 1); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-group]');
    if (b && b.tagName === 'BUTTON') open(b);
  });

  // missing images -> neutral tile (error does not bubble: capture)
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t.tagName === 'IMG' && t.parentNode && t.parentNode.classList.contains('frame')) t.parentNode.classList.add('miss');
  }, true);
  document.addEventListener('load', function (e) {
    var t = e.target;
    if (t && t.tagName === 'IMG' && t.parentNode && t.parentNode.classList.contains('frame')) t.parentNode.classList.remove('miss');
  }, true);
  Array.prototype.forEach.call(document.querySelectorAll('.frame img'), function (im) {
    if (im.complete && im.naturalWidth === 0 && im.getAttribute('src')) im.parentNode.classList.add('miss');
  });

  // day / night toggle on lesson stills
  Array.prototype.forEach.call(document.querySelectorAll('.card'), function (card) {
    var segs = card.querySelectorAll('[data-theme-set]');
    Array.prototype.forEach.call(segs, function (s) {
      s.addEventListener('click', function () {
        var t = s.getAttribute('data-theme-set');
        card.setAttribute('data-theme', t);
        Array.prototype.forEach.call(segs, function (o) { o.setAttribute('aria-pressed', o === s ? 'true' : 'false'); });
        Array.prototype.forEach.call(card.querySelectorAll('button[data-src]'), function (b) {
          var im = b.querySelector('img');
          if (!im) return;
          var want = (t === 'pressnight' && b.dataset.srcNight) ? b.dataset.srcNight : b.dataset.src;
          if (im.getAttribute('src') !== want) { im.parentNode.classList.remove('miss'); im.setAttribute('src', want); }
        });
        var live = card.querySelector('[data-live]');
        if (live) live.setAttribute('href', live.getAttribute('href').replace(/t=[^&]*/, 't=' + t));
      });
    });
  });
})();
`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Fable</title>
<style>${CSS}</style>
</head>
<body>
<div class="wrap">
<header class="top">
  <h1>Fable</h1>
  <p class="lede">A from-scratch hand-drawn teaching engine. Round 1: ten looks. Round 2: one house look, three lessons you can step through.</p>
  <ul class="jump">
    <li><a href="#round2">Round 2 lessons</a></li>
    <li><a href="#house">House look</a></li>
    <li><a href="#round1">Round 1 directions</a></li>
    <li><a href="#box">What is in the box</a></li>
  </ul>
</header>

<main>
<section id="round2" aria-labelledby="h-round2">
  <h2 id="h-round2">Round 2 \u2014 Fable Press lessons</h2>
  <div class="cards">${LESSONS.map(lessonCard).join('\n')}
  </div>
</section>

<section id="house" aria-labelledby="h-house">
  <h2 id="h-house">The house look on the round-1 pages</h2>
  ${pageRow('Day (press)', 'day', 'press')}
  ${pageRow('Night (pressnight)', 'night', 'pressnight')}
</section>

<section id="round1" aria-labelledby="h-round1">
  <div class="sec-head">
    <h2 id="h-round1" style="border:0;padding:0;margin:0">Round 1 \u2014 ten directions</h2>
    <a class="btn primary" href="gallery/fable-directions.html">Open the picker</a>
  </div>
  <ul class="dirs">${directions.map(directionRow).join('\n')}
  </ul>
</section>

<section id="box" aria-labelledby="h-box">
  <h2 id="h-box">What is in the box</h2>
  <div class="box">
    <div>
      <h3>Files</h3>
      <ul>${box.map(([f, d]) => `<li><a href="${esc(f)}">${esc(f)}</a> <span>${esc(d)}</span></li>`).join('')}</ul>
    </div>
    <div>
      <h3>Commands</h3>
      ${cmds.map(([c, d]) => `<div class="cmd"><code>${esc(c)}</code><span>${esc(d)}</span></div>`).join('')}
    </div>
  </div>
</section>
</main>
</div>

<dialog id="lb" aria-label="Image viewer">
  <div class="lb">
    <div class="lb-stage" id="lb-stage">
      <img id="lb-img" alt="">
      <div class="lb-miss">not rendered yet</div>
    </div>
    <div class="lb-bar">
      <button type="button" class="btn" id="lb-prev" aria-label="Previous">\u2190 Prev</button>
      <p class="lb-cap" id="lb-cap" aria-live="polite"></p>
      <button type="button" class="btn" id="lb-next" aria-label="Next">Next \u2192</button>
      <button type="button" class="btn" id="lb-close" aria-label="Close (Esc)">Close</button>
    </div>
  </div>
</dialog>
<script>${JS}</script>
</body>
</html>
`;

fs.writeFileSync(rel('index.html'), html);
console.log(`wrote index.html (${html.length} bytes)`);
for (const w of warnings) console.warn('warn: ' + w);
