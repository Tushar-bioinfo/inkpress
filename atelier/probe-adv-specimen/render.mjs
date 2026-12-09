#!/usr/bin/env node
// Render the adv style specimen: the 11 stills (through `fable still`), then the comparison boards.
//   node atelier/probe-adv-specimen/render.mjs            all stills, then boards
//   node atelier/probe-adv-specimen/render.mjs 01 04      only those stills (no boards)
//   node atelier/probe-adv-specimen/render.mjs boards     only the boards, from the stills on disk
//   node atelier/probe-adv-specimen/render.mjs ba         before-after-layered.png (register B: first pass, second pass, redesign)
//   node atelier/probe-adv-specimen/render.mjs motion     10 mid-motion frames of films/motion-probe.js, then strip-motion-probe.png
//   node atelier/probe-adv-specimen/render.mjs flat       still 08 with flat skin (shot ppl-b3), checks ppl-b2 is unchanged, then before-after-flat-skin.png
// FABLE_ROOT=<dir> uses <dir>/plugin-fable instead of the one in this checkout (e.g. a `git archive HEAD plugin-fable` snapshot).
// Reads plugin-fable/ (the fable command and its headless Chrome helper); writes only inside this folder.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '..', '..');
const PF = join(process.env.FABLE_ROOT ? resolve(process.env.FABLE_ROOT) : ROOT, 'plugin-fable');
const FABLE = join(PF, 'bin', 'fable'), KIT = join(PF, 'kit');
const STILLS = join(HERE, 'stills');
// [shot id in films/specimen.js, file name in stills/]
export const PLATES = [
  ['he-a', '01-he-A-editorial'], ['he-b2', '02-he-B-layered'], ['he-c', '03-he-C-hybrid'],
  ['seg-a', '04-instanseg-A-editorial'], ['seg-b2', '05-instanseg-B-layered'], ['seg-c', '06-instanseg-C-hybrid'],
  ['ppl-a', '07-people-A-editorial'], ['ppl-b2', '08-people-B-layered'], ['ppl-c', '09-people-C-hybrid'],
  ['palette', '10-palette-compare'], ['transition', '11-transition-compare'],
];

// the order of the shots in films/specimen.js: `fable still` names its file by this index
const SHOT_ORDER = ['he-a', 'he-b', 'he-c', 'seg-a', 'seg-b', 'seg-c', 'ppl-a', 'ppl-b', 'ppl-c', 'palette', 'transition', 'ppl-b2', 'seg-b2', 'he-b2', 'ppl-b3'];

// still 08 before (ppl-b2) and after (ppl-b3: skin as one flat tint). The before file on disk must not change.
const FLAT = { before: '08-people-B-layered', after: '08-people-B-layered-flat-skin' };
function shotFile(id) {
  const r = spawnSync(FABLE, ['still', 'specimen', id, '--dir', HERE], { encoding: 'utf8' });
  const src = join(HERE, 'out', 'specimen', 'stills', `still-${String(SHOT_ORDER.indexOf(id) + 1).padStart(2, '0')}-b1.png`);
  console.log(`${id}: exit ${r.status}${r.status ? '\n' + (r.stdout + r.stderr).trim() : ''}`);
  return r.status === 0 && existsSync(src) ? src : null;
}
function flatStills() {
  const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
  const b = shotFile('ppl-b2'), a = shotFile('ppl-b3');
  if (!a || !b) return false;
  const hb = sha(b), hk = sha(join(STILLS, FLAT.before + '.png')), same = hb === hk;
  console.log(`ppl-b2 now   ${hb}\nstills/${FLAT.before}.png ${hk}\nbefore unchanged: ${same ? 'yes' : 'NO'}`);
  copyFileSync(a, join(STILLS, FLAT.after + '.png'));
  console.log(`ppl-b3 -> stills/${FLAT.after}.png`);
  return same;
}

function still(k) {
  const [id, name] = PLATES[k], nn = String(k + 1).padStart(2, '0');
  const r = spawnSync(FABLE, ['still', 'specimen', id, '--dir', HERE], { encoding: 'utf8' });
  const out = (r.stdout + r.stderr).trim();
  const idx = String(SHOT_ORDER.indexOf(id) + 1).padStart(2, '0');
  const src = join(HERE, 'out', 'specimen', 'stills', `still-${idx}-b1.png`);
  if (!existsSync(src) || r.status === 2) { console.log(`${nn} ${id}: FAILED (exit ${r.status})\n${out}`); return false; }
  copyFileSync(src, join(STILLS, name + '.png'));
  console.log(`${nn} ${id}: exit ${r.status} -> stills/${name}.png${r.status ? '\n' + out : ''}`);
  return r.status === 0;
}

// the motion probe: [shot, [p, caption] x 5]. p = shot progress 0..1, passed to `fable still --p` (a real mid-motion frame).
// ball: p = (0.5 + step * 0.8) / 8.2. walk: p = (0.4 + step * 0.56) / 4.92. The film file holds the same numbers.
const MOTION = [
  ['ball', 'Row 1 · loss ball on L(w) = w². Left: rate 0.15 rolls down. Right: rate 0.92 leaps from wall to wall. Same 9 steps, same clock.',
    [[0.1049, 'step 1, in the air'], [0.2463, 'step 2, landing: pressed flat on the wall'], [0.3927, 'step 4, in the air'], [0.5927, 'step 6, in the air'], [0.8902, 'step 9: left has settled, right still leaps']]],
  ['walk', 'Row 2 · walk cycle of the redesigned Layered figure. Pink marks = where a foot was put down. The foot on the ground does not slide.',
    [[0.1951, 'contact: both feet down'], [0.3431, 'loading: weight moves onto the front foot'], [0.4797, 'mid-stance: the free leg passes, knee bent'], [0.6254, 'push-off: the back knee bends'], [0.7620, 'contact again, other foot in front']]],
];
function motionStills() {
  const dir = join(STILLS, 'motion'); mkdirSync(dir, { recursive: true });
  let ok = true;
  MOTION.forEach(([shot, , frames], r) => frames.forEach(([p], k) => {
    const res = spawnSync(FABLE, ['still', 'motion-probe', shot, '--p', String(p), '--dir', HERE], { encoding: 'utf8' });
    const src = join(HERE, 'out', 'motion-probe', 'stills', `still-0${r + 1}-p${p}.png`);
    if (res.status !== 0 || !existsSync(src)) { ok = false; console.log(`${shot} p=${p}: FAILED (exit ${res.status})\n${(res.stdout + res.stderr).trim()}`); return; }
    copyFileSync(src, join(dir, `${shot}-${k + 1}.png`));
    console.log(`${shot} p=${p}: exit ${res.status} -> stills/motion/${shot}-${k + 1}.png`);
  }));
  return ok;
}

async function boards(what = 'boards') {
  const { launch } = await import(pathToFileURL(join(KIT, 'tools', 'chrome.mjs')).href);
  const b = await launch();
  try {
    const pg = await b.page();
    const img = (k) => pathToFileURL(join(STILLS, PLATES[k][1] + '.png')).href;
    const css = `<link rel="stylesheet" href="${pathToFileURL(join(KIT, 'kernel', 'fonts.css')).href}"><style>
      html,body{margin:0;background:#17131f;color:#f1ebdd;font-family:'Space Grotesk',system-ui,sans-serif}
      .wrap{padding:44px;display:inline-block}
      h1{font:900 64px 'Big Shoulders Display',sans-serif;letter-spacing:.02em;margin:0 0 6px;text-transform:uppercase}
      h1 b{color:#ff4f8b;font-weight:900} .sub{font-size:24px;opacity:.72;margin:0 0 30px}
      .grid{display:grid;gap:18px;align-items:center}
      .col,.row{font:900 40px 'Big Shoulders Display',sans-serif;letter-spacing:.04em;text-transform:uppercase}
      .col{text-align:center;padding-bottom:4px} .col small,.row small{display:block;font:600 20px 'Space Grotesk',sans-serif;letter-spacing:.02em;text-transform:none;opacity:.7;margin-top:2px}
      .row{writing-mode:vertical-rl;transform:rotate(180deg);text-align:center}
      h2{font:600 30px 'Space Grotesk',sans-serif;margin:26px 0 12px;opacity:.9} .cap{font-size:24px;opacity:.8;margin-top:8px;text-align:center}
      .col small b{color:#ff4f8b;font-weight:600}
      img{display:block;width:var(--tw);height:calc(var(--tw)*9/16);box-shadow:0 2px 0 #ff4f8b}
      </style>`;
    const REG = [['A', 'Editorial poster', 'cut paper, flat plates'], ['B', 'Layered, redesigned', 'cut paper in light: soft shade, soft shadows, grain'], ['C', 'Hybrid', 'canvas grain plate + crisp vectors']];
    const TOP = [['H&E', 'colour deconvolution'], ['InstanSeg', 'pixels to seeds'], ['People', 'word of mouth']];
    const head = REG.map((r) => `<div class="col">${r[0]} · ${r[1]}<small>${r[2]}</small></div>`).join('');
    async function shoot(html, out) {
      const hf = join(HERE, 'out', 'board.html');
      mkdirSync(dirname(hf), { recursive: true });
      writeFileSync(hf, `<!doctype html><meta charset="utf-8"><title>board</title>${css}<div class="wrap">${html}</div>
        <script>Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => 0))]).then(() => { document.title = 'READY'; });</script>`);
      await pg.size(800, 600);
      await pg.goto(pathToFileURL(hf).href);
      const [W, H] = await pg.eval('(() => { const r = document.querySelector(".wrap").getBoundingClientRect(); return [Math.ceil(r.width), Math.ceil(r.height)]; })()');
      await pg.size(W, H);
      const r = await pg.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
      writeFileSync(join(HERE, out), Buffer.from(r.data, 'base64'));
      console.log(`${out}: ${W} x ${H}`);
    }
    if (what === 'ba') {
      const cols = [['before', 'Before · first pass', 'dot screens for shade, glow and ground · plate offset 6, 5 px'],
        ['rejected-pass2', 'Second pass · turned down', 'fewer and lighter dot screens · offset 4, 3 px · shadows 60 % as far'],
        [null, 'After · redesign', 'no dot screens, plates in register · painted light, soft shadows, printed as grain']];
      const rows = [[1, 'H&E', 'loupe, slide, two filters'], [4, 'InstanSeg', 'nuclei under a loupe'], [7, 'People', 'word of mouth at a bus stop']];
      const src = (dir, k) => pathToFileURL(dir ? join(STILLS, dir, PLATES[k][1] + '.png') : join(STILLS, PLATES[k][1] + '.png')).href;
      await shoot(`<h1>Layered register <b>·</b> before and after</h1><p class="sub">Stills 02, 05 and 08. Same subjects, same layout, same two inks. Only the way the picture is made changes.</p>
        <div class="grid" style="--tw:1280px;grid-template-columns:64px repeat(3,1280px)"><div></div>${cols.map((c) => `<div class="col">${c[1]}<small>${c[2]}</small></div>`).join('')}
        ${rows.map((t) => `<div class="row">${t[1]}<small>${t[2]}</small></div>` + cols.map((c) => `<img src="${src(c[0], t[0])}">`).join('')).join('')}</div>`, 'before-after-layered.png');
      return;
    }
    if (what === 'flat') {
      // crop boxes [x, y, size] in stage pixels, shown 4x with no smoothing; the same box on both sides
      const Z = 4, CROPS = [['Face · hat', 340, 370, 120], ['Face · the teller', 700, 410, 120], ['Face · eyes shut', 1050, 410, 120],
        ['Face · beanie and scarf', 1200, 380, 120], ['Hand · at the side', 850, 570, 120], ['Hand · on the umbrella', 1520, 490, 120]];
      const src = (n) => pathToFileURL(join(STILLS, n + '.png')).href;
      const crop = (n, x, y, s) => `<div style="width:${s * Z}px;height:${s * Z}px;overflow:hidden;box-shadow:0 2px 0 #ff4f8b"><img src="${src(n)}" style="--tw:${1920 * Z}px;width:${1920 * Z}px;height:${1080 * Z}px;margin:${-y * Z}px 0 0 ${-x * Z}px;image-rendering:pixelated;box-shadow:none"></div>`;
      await shoot(`<h1>Still 08 <b>·</b> skin as a flat tint</h1><p class="sub">Faces, necks and hands: one even pale pink (50 % pink ink, no grain) in place of a 42 to 60 % pink gradient printed as grain. Soft violet shadow on skin dropped; eyes kept. Coats, shadows and grain elsewhere: unchanged.</p>
        <div class="grid" style="--tw:1600px;grid-template-columns:repeat(2,1600px)"><div class="col">Before<small>shot ppl-b2 · skin printed as grain</small></div><div class="col">After<small>shot ppl-b3 · skin as one flat tint</small></div>
        <img src="${src(FLAT.before)}"><img src="${src(FLAT.after)}"></div>
        <h2>Zoomed ${Z}x, no smoothing · same crop box on both sides</h2>
        <div class="grid" style="grid-template-columns:repeat(3,auto);column-gap:56px;row-gap:28px;justify-content:start">
        ${CROPS.map(([t, x, y, s]) => `<div><div class="cap" style="text-align:left;margin:0 0 8px">${t} · box ${x}, ${y}, ${s} × ${s} px</div><div style="display:grid;grid-template-columns:repeat(2,auto);gap:12px">
          <div class="col" style="font-size:30px">Before</div><div class="col" style="font-size:30px">After</div>${crop(FLAT.before, x, y, s)}${crop(FLAT.after, x, y, s)}</div></div>`).join('')}</div>`, 'before-after-flat-skin.png');
      return;
    }
    if (what === 'motion') {
      await shoot(`<h1>motion probe <b>·</b> the untouched engine, mid-motion</h1><p class="sub">Ten real frames of films/motion-probe.js, each from <code>fable still --p</code>. Nothing in plugin-fable/ was changed.</p>
        ${MOTION.map(([shot, title, frames]) => `<h2>${title}</h2><div class="grid" style="--tw:760px;grid-template-columns:repeat(5,760px);align-items:start">
        ${frames.map(([p, cap], k) => `<div><img src="${pathToFileURL(join(STILLS, 'motion', `${shot}-${k + 1}.png`)).href}"><div class="cap">${k + 1} · ${cap}</div></div>`).join('')}</div>`).join('')}`, 'strip-motion-probe.png');
      return;
    }
    await shoot(`<h1>adv style specimen <b>·</b> topics × registers</h1><p class="sub">Each tile is a full 1920 × 1080 Fable stage, two inks on paper. Rows = topic, columns = register.</p>
      <div class="grid" style="--tw:1120px;grid-template-columns:64px repeat(3,1120px)"><div></div>${head}
      ${TOP.map((t, r) => `<div class="row">${t[0]}<small>${t[1]}</small></div>` + [0, 1, 2].map((c) => `<img src="${img(r * 3 + c)}">`).join('')).join('')}</div>`, 'board-matrix.png');
    for (const [r, file] of [[0, 'strip-he.png'], [1, 'strip-instanseg.png'], [2, 'strip-people.png']]) {
      await shoot(`<h1>${TOP[r][0]} <b>·</b> ${TOP[r][1]}</h1><p class="sub">The same subject in the three registers.</p>
        <div class="grid" style="--tw:1600px;grid-template-columns:repeat(3,1600px)">${head}${[0, 1, 2].map((c) => `<img src="${img(r * 3 + c)}">`).join('')}</div>`, file);
    }
  } finally { await b.close(); }
}

const args = process.argv.slice(2);
mkdirSync(STILLS, { recursive: true });
if (args[0] === 'boards') await boards();
else if (args[0] === 'ba') await boards('ba');
else if (args[0] === 'flat') { const ok = flatStills(); await boards('flat'); process.exit(ok ? 0 : 1); }
else if (args[0] === 'motion') { const ok = motionStills(); await boards('motion'); process.exit(ok ? 0 : 1); }
else if (args.length) { let ok = true; for (const a of args) ok = still(+a - 1) && ok; process.exit(ok ? 0 : 1); }
else { let ok = true; for (let k = 0; k < PLATES.length; k++) ok = still(k) && ok; await boards(); process.exit(ok ? 0 : 1); }
