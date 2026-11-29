#!/usr/bin/env node
// Fable films: beat stills + lint + storyboard sheet, or a voiced MP4. One persistent headless Chrome per worker,
// driven over the Chrome DevTools Protocol (remote-debugging pipe; no puppeteer, no network).
//   node tools/film.mjs <film>[:<theme>] --stills [--shots 3,miss] [--p 0.5]
//       -> out/film/<film>/<theme>/shot-NN-bM.png (one per beat, settled; a one-beat shot: shot-NN.png),
//          lint lines, out/_sheet-film-<film>-<theme>[-k].png (24 stills a page, spoken line under each)
//       --p 0.5: one PNG per shot at that shot fraction instead (shot-NN-p0.5.png), old style
//   node tools/film.mjs <film>[:<theme>] --mp4 [--shots a,b] [--workers 3] [--crf 20] [--keep]
//       -> out/film/<film>/<film>-<theme>.mp4, <film>.srt (one cue per beat), script.md
//          with --shots: only those shots (ids or 1-based numbers) -> <film>-<theme>-clip.mp4
// Theme defaults to the film's `theme`, else plate. Audio + durations come from tools/voice.mjs (one wav per beat).
// Exit 1 on any lint issue or error (warnings do not fail). Chrome processes are killed on exit, error and SIGINT.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync, linkSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const TMP = process.env.FABLE_TMP || tmpdir();
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const FPS = 30, MAX_BYTES = 19.8e6, SHEET_PAGE = 24, LEAN = 1.3;
export const filmDir = (f) => join(ROOT, 'out', 'film', f);
/* ------------------------------------------------------------------ chrome over CDP (pipe) */
const live = new Set(), temps = new Set();
function killAll() {
  for (const b of live) b.kill();
  for (const d of temps) { try { rmSync(d, { recursive: true, force: true }); } catch {} temps.delete(d); }
}
let hooked = false;
function hook() {
  if (hooked) return; hooked = true;
  process.on('exit', killAll);
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { killAll(); process.exit(130); });
  process.on('uncaughtException', (e) => { console.error('ERROR', e && e.stack || e); killAll(); process.exit(1); });
  process.on('unhandledRejection', (e) => { console.error('ERROR', e && e.stack || e); killAll(); process.exit(1); });
}

export async function launch() {
  hook();
  mkdirSync(TMP, { recursive: true });
  const ud = mkdtempSync(join(TMP, 'fm_chrome-'));
  const args = ['--headless=new', '--disable-dev-shm-usage', '--no-sandbox', '--disable-gpu', '--user-data-dir=' + ud,
    '--window-size=1920,1080', '--hide-scrollbars', '--force-device-scale-factor=1', '--mute-audio', '--allow-file-access-from-files',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-component-update', '--disable-sync',
    '--remote-debugging-pipe', ...(process.env.FABLE_CHROME_ARGS || '').split(/\s+/).filter(Boolean), 'about:blank'];
  /* Chrome puts its singleton socket under TMPDIR; Linux socket paths stop at 107 bytes, so a long TMPDIR kills it */
  const env = { ...process.env }, base = env.TMPDIR || tmpdir();
  if (base.length + 60 > 107) env.TMPDIR = '/tmp';
  const p = spawn(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], detached: true, env });
  let err = ''; p.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
  const b = new Browser(p, ud, () => err);
  live.add(b);
  await b.ready();
  return b;
}

class Browser {
  constructor(proc, ud, err) {
    this.p = proc; this.ud = ud; this.err = err; this.id = 0; this.wait = new Map(); this.subs = []; this.dead = false;
    let buf = Buffer.alloc(0);
    proc.stdio[4].on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      let k;
      while ((k = buf.indexOf(0)) >= 0) { const msg = JSON.parse(buf.subarray(0, k).toString('utf8')); buf = buf.subarray(k + 1); this.onMsg(msg); }
    });
    proc.on('exit', () => { this.dead = true; for (const [, w] of this.wait) w.rej(new Error('chrome exited: ' + this.err().slice(-600))); this.wait.clear(); });
    proc.stdio[3].on('error', () => {});
  }
  onMsg(m) {
    if (m.id != null && this.wait.has(m.id)) {
      const w = this.wait.get(m.id); this.wait.delete(m.id);
      if (m.error) w.rej(new Error(w.method + ': ' + m.error.message)); else w.res(m.result);
    } else if (m.method) this.subs = this.subs.filter((s) => !(s.method === m.method && s.session === m.sessionId && (s.fn(m.params), true)));
  }
  send(method, params = {}, session, timeout = 60000) {
    if (this.dead) return Promise.reject(new Error('chrome is not running'));
    const id = ++this.id, msg = { id, method, params };
    if (session) msg.sessionId = session;
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.wait.delete(id); rej(new Error(method + ': timeout')); }, timeout);
      this.wait.set(id, { method, res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
      this.p.stdio[3].write(JSON.stringify(msg) + '\0');
    });
  }
  once(method, session) { return new Promise((res) => this.subs.push({ method, session, fn: res })); }
  async ready() { await this.send('Browser.getVersion', {}, null, 30000); }
  async page() {
    const { targetInfos } = await this.send('Target.getTargets');
    let t = targetInfos.find((x) => x.type === 'page');
    if (!t) t = { targetId: (await this.send('Target.createTarget', { url: 'about:blank' })).targetId };
    const { sessionId } = await this.send('Target.attachToTarget', { targetId: t.targetId, flatten: true });
    const pg = new Page(this, sessionId);
    await pg.send('Page.enable'); await pg.send('Runtime.enable');
    await pg.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    return pg;
  }
  kill() {
    if (!live.has(this)) return;
    live.delete(this);
    try { process.kill(-this.p.pid, 'SIGKILL'); } catch {}
    try { this.p.kill('SIGKILL'); } catch {}
    try { rmSync(this.ud, { recursive: true, force: true }); } catch {}
  }
  async close() {
    if (!live.has(this)) return;
    const gone = new Promise((res) => (this.dead ? res() : this.p.once('exit', res)));
    try { await Promise.race([this.send('Browser.close', {}, null, 3000), gone]); } catch {}
    await Promise.race([gone, new Promise((r) => setTimeout(r, 3000))]);
    this.kill();
  }
}
class Page {
  constructor(b, s) { this.b = b; this.s = s; this.logs = []; }
  send(m, p, t) { return this.b.send(m, p, this.s, t); }
  async goto(url, timeout = 60000) {
    const loaded = this.b.once('Page.loadEventFired', this.s);
    await this.send('Page.navigate', { url });
    await loaded;
    const t0 = Date.now();
    while ((await this.eval('document.title')) !== 'READY') {
      if (Date.now() - t0 > timeout) throw new Error('page did not finish: ' + url);
      await new Promise((r) => setTimeout(r, 50));
    }
    const res = await this.eval("(document.getElementById('fable-result') || {}).textContent || 'null'");
    return JSON.parse(res);
  }
  async eval(expr, timeout) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, timeout);
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  }
  async shot(format = 'png', quality) {
    const o = { format, captureBeyondViewport: false, optimizeForSpeed: true, clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 1 } };
    if (format === 'jpeg') o.quality = quality || 95;
    const r = await this.send('Page.captureScreenshot', o);
    return Buffer.from(r.data, 'base64');
  }
}
export const filmUrl = (f, t, q = {}) => pathToFileURL(join(ROOT, 'film.html')).href + '?' + new URLSearchParams({ f, ...(t ? { t } : {}), shot: '1', ...q }).toString();

/* open a page on the film in shot mode; returns { b, pg, res } */
export async function openFilm(f, t, q = {}) {
  const b = await launch(), pg = await b.page();
  const res = await pg.goto(filmUrl(f, t, { i: '0', p: '1', lint: '0', ...q }));
  if (!res || res.error || !res.ok) { await b.close(); throw new Error('film page: ' + (res ? res.error : 'no result')); }
  return { b, pg, res };
}
/* shot list (id, say, scene, ...) as the page sees it, after Fable.film() normalised it */
export async function filmInfo(f) {
  const { b, res } = await openFilm(f, null, { info: '1' });
  await b.close();
  return res.info;
}


/* fresh audio only: an index entry for the beat whose text equals the beat's say and whose wav exists.
   index.json (tools/voice.mjs): { "<shotId>.<beat>": { key, text, voice, speed, sec, file: "audio/<key>.wav" } } */
export function freshDurations(f, shots) {
  const dir = filmDir(f), ixf = join(dir, 'audio', 'index.json'), out = {}, files = {}, stale = [], missing = [];
  let ix = {};
  try { ix = JSON.parse(readFileSync(ixf, 'utf8')); } catch {}
  for (const s of shots) for (const b of s.beats) {
    if (!b.say) continue;
    const e = ix[b.key];
    if (e && e.file && e.text === b.say && e.sec > 0 && existsSync(join(dir, e.file))) { out[b.key] = e.sec; files[b.key] = join(dir, e.file); }
    else if (e && e.file) stale.push(b.key); else missing.push(b.key);
  }
  return { durations: out, files, stale, missing };
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });
  if (r.status !== 0) throw new Error(cmd + ' failed (' + r.status + '): ' + String(r.stderr || '').split('\n').slice(-8).join('\n'));
  return r.stdout;
}
const rel = (p) => p.replace(ROOT + '/', '');
const pad2 = (n) => String(n).padStart(2, '0');
function tagOf(l) { return l.error ? 'ERROR' : l.issues.length ? 'LINT ' + l.issues.length : l.allowed.length ? 'ALLOW' : 'OK'; }
function printLint(l, n, extra) {
  const tag = tagOf(l), b = l.nb != null ? ` b${l.m + 1}/${l.nb}` : '';
  console.log(`${tag.padEnd(8)} ${pad2(l.i + 1)}/${pad2(n)}${b.padEnd(7)} ${String(l.id).padEnd(12)} ${extra || ''}`);
  if (l.error) console.log('   ' + String(l.error).split('\n').slice(0, 4).join('\n   '));
  for (const x of (l.issues || []).slice(0, 12)) console.log('   ' + JSON.stringify(x));
  for (const x of l.allowed || []) console.log('   ALLOW ' + JSON.stringify(x));
  for (const x of l.warnings || []) console.log('   WARN  ' + JSON.stringify(x));
  return tag === 'OK' || tag === 'ALLOW' ? 0 : 1;
}
/* --shots 3,miss -> shot indices (1-based numbers or ids), in film order, no repeats */
function pickShots(arg, shots) {
  if (!arg) return shots.map((s) => s.i);
  const want = new Set();
  for (const w of String(arg).split(',').map((x) => x.trim()).filter(Boolean)) {
    const s = /^\d+$/.test(w) ? shots[+w - 1] : shots.find((x) => x.id === w);
    if (!s) throw new Error(`--shots: no shot "${w}" (1..${shots.length} or an id)`);
    want.add(s.i);
  }
  return [...want].sort((a, b) => a - b);
}
/* noLean: a scene (run of shots) with 3+ top-level parts visible somewhere and no camera zoom of 1.3+ in any beat */
function leanWarnings(lints, shots, picked) {
  const runs = new Map();
  for (const l of lints) {
    if (!l || l.error || l.run == null) continue;
    const r = runs.get(l.run) || { top: new Set(), z: 1, scene: l.scene || l.id, shots: new Set() };
    (l.top || []).forEach((t) => r.top.add(t)); r.z = Math.max(r.z, l.camZ || 1); r.shots.add(l.i);
    runs.set(l.run, r);
  }
  const out = [];
  for (const [k, r] of runs) {
    const all = shots.filter((s) => s.run === k).every((s) => picked.includes(s.i));
    if (all && r.top.size >= 3 && r.z < LEAN) out.push({ rule: 'noLean', scene: r.scene, parts: [...r.top], maxZoom: +r.z.toFixed(2), want: 'a beat with cam z >= ' + LEAN });
  }
  return out;
}

/* ------------------------------------------------------------------ storyboard sheet (drawn by Chrome) */
const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function sheet(pg, items, outPng, title) {
  const cols = Math.min(4, items.length), tw = 480, gap = 14, W = cols * tw + (cols + 1) * gap;
  const html = `<!doctype html><meta charset="utf-8"><title>sheet</title><style>
    html,body{margin:0;background:#18141e;color:#f2eee8;font:20px/1.3 system-ui,"DejaVu Sans",sans-serif}
    body{width:${W}px} h1{font-size:20px;font-weight:600;margin:0;padding:${gap}px ${gap}px 0;opacity:.8}
    .g{display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:${gap}px;padding:${gap}px}
    img{width:${tw}px;height:${Math.round(tw * 9 / 16)}px;display:block}
    .h{display:flex;justify-content:space-between;gap:8px;font-size:18px;font-weight:700;margin-top:6px}
    .ok{color:#8fe3a0}.bad{color:#ff8f8f}.allow{color:#ffd479}.s{font-size:20px;margin-top:2px}.w{font-size:16px;color:#ffd479;opacity:.9}
    </style><h1>${escH(title)}</h1><div class="g">${items.map((it) => `<div><img src="${pathToFileURL(it.png).href}">
    <div class="h"><span>${escH(it.head)}</span><span class="${it.tag === 'OK' ? 'ok' : it.tag === 'ALLOW' ? 'allow' : 'bad'}">${escH(it.tag)}</span></div>
    <div class="s">${escH(it.say || '(no voice)')}</div>${it.warn ? `<div class="w">${escH(it.warn)}</div>` : ''}</div>`).join('')}</div>
    <script>Promise.all([...document.images].map((i) => i.decode().catch(() => 0))).then(() => { document.title = 'READY'; });</script>`;
  const hf = join(TMP, `fm_sheet_${process.pid}_${Date.now()}.html`);
  writeFileSync(hf, html); temps.add(hf);
  await pg.send('Emulation.setDeviceMetricsOverride', { width: W, height: 200, deviceScaleFactor: 1, mobile: false });
  await pg.goto(pathToFileURL(hf).href);
  const H = await pg.eval('Math.ceil(document.body.getBoundingClientRect().bottom)');
  await pg.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  const r = await pg.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
  writeFileSync(outPng, Buffer.from(r.data, 'base64'));
  rmSync(hf, { force: true }); temps.delete(hf);
  return [W, H];
}

/* ------------------------------------------------------------------ stills */
async function setup(f, want) {
  const o = await openFilm(f, want);
  const theme = o.res.theme;
  if (want && theme !== want) console.log(`note: theme "${want}" not found, the page used "${theme}"`);
  const info0 = await o.pg.eval('__film.info()');
  const fr = freshDurations(f, info0.shots);
  await o.pg.eval(`__film.setDurations(${JSON.stringify(fr.durations)})`);
  const info = await o.pg.eval('__film.info()');
  return { ...o, theme, fr, info, shots: info.shots };
}
async function stills(f, want, argv) {
  const t0 = Date.now(), { b, pg, theme, fr, info, shots } = await setup(f, want);
  const pArg = opt(argv, '--p');
  const pick = pickShots(opt(argv, '--shots'), shots);
  const dir = join(filmDir(f), theme); mkdirSync(dir, { recursive: true });
  let bad = 0, total = 0, nBeats = 0; const items = [], lints = [];
  if (pArg != null) {   /* old style: one PNG per shot at shot fraction p */
    const p = Math.max(0, Math.min(1, +pArg));
    for (const i of pick) {
      const png = join(dir, `shot-${pad2(i + 1)}-p${p}.png`);
      let l;
      try { await pg.eval(`__film.frame(${i}, ${p})`); writeFileSync(png, await pg.shot('png')); l = await pg.eval(`__film.lint(${i})`); }
      catch (e) { l = { i, id: shots[i].id, error: e.message, issues: [], allowed: [], warnings: [] }; }
      bad += printLint(l, shots.length, `p ${p}  ${rel(png)}`);
      items.push({ png, head: `${pad2(i + 1)} ${shots[i].id}  p ${p}`, say: shots[i].say, tag: tagOf(l) });
    }
  } else {
    for (const i of pick) {
      const s = shots[i]; total += s.dur;
      for (const bt of s.beats) {
        nBeats++;
        const png = join(dir, s.nb === 1 ? `shot-${pad2(i + 1)}.png` : `shot-${pad2(i + 1)}-b${bt.m + 1}.png`);
        let l;
        try {
          await pg.eval(`__film.frame(${i}, null, { beat: ${bt.m} })`);
          writeFileSync(png, await pg.shot('png'));
          l = await pg.eval(`__film.lintBeat(${i}, ${bt.m})`);
        } catch (e) { l = { i, id: s.id, m: bt.m, nb: s.nb, error: e.message, issues: [], allowed: [], warnings: [] }; }
        lints.push(l);
        bad += printLint(l, shots.length, `${bt.dur.toFixed(1).padStart(4)} s  ${(l.words || []).length} words  z ${(l.camZ || 1).toFixed(2)}  ${rel(png)}  "${bt.say}"`);
        const warn = (l.warnings || []).map((w) => w.rule).join(' ');
        items.push({ png, head: `${pad2(i + 1)} ${s.id} · beat ${bt.m + 1}/${s.nb}`, say: bt.say, tag: tagOf(l), warn: warn ? 'warn: ' + warn : '' });
      }
    }
    for (const w of leanWarnings(lints, shots, pick)) console.log('WARN     ' + JSON.stringify(w));
  }
  if (items.length) {
    const base = `_sheet-film-${f}-${theme}${pArg != null ? '-p' + (+pArg) : ''}`, pages = Math.ceil(items.length / SHEET_PAGE);
    for (let k = 0; k < pages; k++) {
      const png = join(ROOT, 'out', pages === 1 ? `${base}.png` : `${base}-${k + 1}.png`);
      try {
        const sz = await sheet(pg, items.slice(k * SHEET_PAGE, (k + 1) * SHEET_PAGE), png, `${info.name} · ${theme} · ${pages > 1 ? `page ${k + 1}/${pages} · ` : ''}${items.length} stills`);
        console.log(`sheet    ${rel(png)}  ${sz[0]}x${sz[1]}`);
      } catch (e) { console.log('ERROR    sheet: ' + e.message); bad++; }
    }
  }
  await b.close();
  const audioNote = fr.stale.length ? `  stale audio (run tools/voice.mjs): ${fr.stale.join(', ')}` : '';
  console.log(`${pick.length} shots, ${nBeats || pick.length} stills, ${total.toFixed(1)} s of film (${Object.keys(fr.durations).length} beats with voice)${audioNote}, wall ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return bad;
}

/* ------------------------------------------------------------------ mp4 */
async function mp4(f, want, argv) {
  const T0 = Date.now();
  const main = await setup(f, want), { theme, fr, info, shots } = main;
  if (fr.stale.length) console.log('WARN     stale audio (say changed; run tools/voice.mjs), silent: ' + fr.stale.join(', '));
  if (fr.missing.length) console.log('note     no audio yet, silent with estimated length: ' + fr.missing.join(', '));
  const clip = opt(argv, '--shots') != null, pick = pickShots(opt(argv, '--shots'), shots);
  /* lint every beat first (no PNGs) */
  let bad = 0; const lints = [];
  for (const i of pick) for (const bt of shots[i].beats) {
    let l; try { l = await main.pg.eval(`__film.lintBeat(${i}, ${bt.m})`); } catch (e) { l = { i, id: shots[i].id, m: bt.m, nb: shots[i].nb, error: e.message, issues: [], allowed: [], warnings: [] }; }
    lints.push(l); bad += printLint(l, shots.length, `${bt.dur.toFixed(1).padStart(4)} s  "${bt.say}"`);
  }
  for (const w of leanWarnings(lints, shots, pick)) console.log('WARN     ' + JSON.stringify(w));
  await main.b.close();
  const broken = lints.filter((l) => l.error);
  if (broken.length) { console.log('ERROR    not rendering: shot(s) ' + [...new Set(broken.map((l) => l.i + 1))].join(', ') + ' throw (see above)'); return bad + 1; }

  /* frames: shot i has round(dur * 30) frames; frame k shows time k / 30 s into the shot */
  const P = pick.map((i) => shots[i]), nf = P.map((s) => Math.max(1, Math.round(s.dur * FPS))), start = [];
  nf.reduce((a, k, j) => ((start[j] = a), a + k), 0);
  const NF = nf.reduce((a, b) => a + b, 0);
  const W = Math.max(1, Math.min(+(opt(argv, '--workers') || 3), P.length));
  const ranges = []; let acc = 0, from = 0;
  for (let j = 0; j < P.length; j++) {
    acc += nf[j];
    const left = W - ranges.length;
    if ((acc >= NF / W * (ranges.length + 1) && left > 1 && P.length - j - 1 >= left - 1) || j === P.length - 1) { ranges.push([from, j]); from = j + 1; }
  }
  const fdir = mkdtempSync(join(TMP, `fm_frames_${f}_`));
  if (!argv.includes('--keep')) temps.add(fdir);
  const stat = { rendered: 0, reused: 0, buildMs: 0, frameMs: 0, backs: 0 };
  const file = (g) => join(fdir, `f${String(g).padStart(6, '0')}.jpg`);
  console.log(`render   ${NF} frames (${(NF / FPS).toFixed(2)} s) of ${P.length} shots on ${ranges.length} workers: ${ranges.map((r) => `${P[r[0]].i + 1}-${P[r[1]].i + 1}`).join(', ')}`);
  const tR = Date.now(), fails = [];
  await Promise.all(ranges.map(async ([a, z]) => { try {
    const { b, pg } = await openFilm(f, theme, { i: String(P[a].i), p: '0' });
    await pg.eval(`__film.setDurations(${JSON.stringify(fr.durations)})`);
    let prev = null;
    for (let j = a; j <= z; j++) for (let k = 0; k < nf[j]; k++) {
      const i = P[j].i;
      if (k === 0) {   /* the shot's back (paper + furniture) as one lossless image: see draw() in film.html */
        const bk = await pg.eval(`__film.backKey(${i})`);
        if (!bk.have) {
          const key = await pg.eval(`__film.showBack(${i})`), png = await pg.shot('png');
          await pg.eval(`__film.setBack(${JSON.stringify(key)}, "data:image/png;base64,${png.toString('base64')}")`);
          stat.backs++; prev = null;
        }
      }
      const t = Math.min(P[j].dur, k / FPS), g = start[j] + k, t1 = Date.now();
      const r = await pg.eval(`__film.frame(${i}, null, { t: ${t} })`);
      if (r.same && prev) { linkSync(prev, file(g)); stat.reused++; }
      else { writeFileSync(file(g), await pg.shot('jpeg', 95)); stat.rendered++; stat.buildMs += r.ms; stat.frameMs += Date.now() - t1; }
      prev = file(g);
    }
    await b.close();
  } catch (e) { fails.push(`shots ${P[a].i + 1}-${P[z].i + 1}: ${String(e.message).split('\n')[0]}`); } }));
  if (fails.length) { for (const m of fails) console.log('ERROR    render ' + m); killAll(); return bad + 1; }
  const renderS = (Date.now() - tR) / 1000;

  /* audio: each beat's wav starts on the first frame that shows the beat (its cue); mixed over silence */
  const outDir = filmDir(f); mkdirSync(outDir, { recursive: true });
  const TOT = (NF / FPS).toFixed(6), track = join(fdir, 'track.wav'), ins = [], chains = [], cues = [];
  P.forEach((s, j) => s.beats.forEach((bt, m) => {
    const g0 = start[j] + Math.min(nf[j] - 1, Math.ceil(bt.start * FPS - 1e-6));
    const g1 = m + 1 < s.beats.length ? start[j] + Math.ceil(s.beats[m + 1].start * FPS - 1e-6) : start[j] + nf[j];
    cues.push({ s, bt, a: g0 / FPS, b: g1 / FPS, audio: fr.durations[bt.key] != null });
    if (fr.durations[bt.key] == null) return;
    ins.push('-i', fr.files[bt.key]);
    const n = ins.length / 2 - 1;
    chains.push(`[${n}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,adelay=${Math.round(g0 / FPS * 1000)}:all=1[a${n}]`);
  }));
  const nA = ins.length / 2;
  const fc = [`anullsrc=r=48000:cl=mono,atrim=0:${TOT},aformat=sample_fmts=fltp:channel_layouts=mono[base]`, ...chains,
    `[base]${Array.from({ length: nA }, (_, n) => `[a${n}]`).join('')}amix=inputs=${nA + 1}:normalize=0:duration=first:dropout_transition=0,atrim=0:${TOT},asetpts=N/SR/TB[out]`].join(';');
  run('ffmpeg', ['-y', '-v', 'error', ...ins, '-filter_complex', fc, '-map', '[out]', '-ar', '48000', '-ac', '1', track]);

  /* encode; raise crf until the file fits */
  const mp4f = join(outDir, clip ? `${f}-${theme}-clip.mp4` : `${f}-${theme}.mp4`);
  let crf = +(opt(argv, '--crf') || 20), size = 0; const tries = [];
  const tE = Date.now();
  for (;;) {
    run('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-i', join(fdir, 'f%06d.jpg'), '-i', track, '-map', '0:v', '-map', '1:a',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-r', String(FPS), '-threads', '0',
      '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', mp4f]);
    size = statSync(mp4f).size; tries.push(`crf ${crf}: ${(size / 1e6).toFixed(2)} MB`);
    if (size <= MAX_BYTES || crf >= 40) break;
    crf += 3;
  }
  const encS = (Date.now() - tE) / 1000;

  /* captions (one cue per beat) and script; the clip writes <film>-clip.srt only */
  const ts = (s) => { const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, ss = Math.floor(ms / 1000) % 60; return `${pad2(h)}:${pad2(m)}:${pad2(ss)},${String(ms % 1000).padStart(3, '0')}`; };
  const srt = cues.filter((c) => c.bt.say).map((c, k) => `${k + 1}\n${ts(c.a)} --> ${ts(c.b)}\n${c.bt.say}\n`).join('\n');
  const srtf = join(outDir, clip ? `${f}-clip.srt` : `${f}.srt`);
  writeFileSync(srtf, srt);
  const esc = (x) => String(x == null ? '' : x).replace(/\|/g, '\\|');
  const camTxt = (c) => !c ? '' : c.wide ? 'wide' : c.point ? `[${c.point.join(', ')}]${c.z != null ? ' z ' + c.z : ''}` : `on ${c.keys.join('+')}${c.fit != null ? ' fit ' + c.fit : ''}${c.z != null ? ' z ' + c.z : ''}`;
  const lintOf = (i, m) => lints.find((l) => l.i === i && l.m === m) || {};
  if (!clip) {
    const md = [`# ${info.name} — script`, '', `Theme ${theme}, ${shots.length} shots, ${cues.length} beats, ${(NF / FPS).toFixed(1)} s. Built by tools/film.mjs.`, '',
      '| shot | beat | at s | say | show | focus | cam | on screen |', '|---|---|---|---|---|---|---|---|',
      ...cues.map((c) => `| ${c.bt.m === 0 ? `${c.s.i + 1} ${esc(c.s.id)}${c.s.scene ? ' (' + esc(c.s.scene) + ')' : ''}` : ''} | ${c.bt.m + 1} | ${c.a.toFixed(1)} | ${esc(c.bt.say)} | ${esc((c.bt.show || []).join(', '))}${c.bt.hide && c.bt.hide.length ? ' −' + esc(c.bt.hide.join(', ')) : ''} | ${c.bt.focus === undefined ? '' : c.bt.focus === null ? 'all' : esc(c.bt.focus.join(', '))} | ${esc(camTxt(c.bt.cam))} | ${esc((lintOf(c.s.i, c.bt.m).words || []).join(' ')) || '—'} |`)].join('\n') + '\n';
    writeFileSync(join(outDir, 'script.md'), md);
  }

  const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height,r_frame_rate,pix_fmt', '-of', 'json', mp4f]));
  if (!argv.includes('--keep')) { rmSync(fdir, { recursive: true, force: true }); temps.delete(fdir); } else console.log('frames kept in ' + fdir);
  const v = probe.streams.find((s) => s.codec_type === 'video') || {}, a = probe.streams.find((s) => s.codec_type === 'audio');
  console.log(`frames   ${stat.rendered} rendered, ${stat.reused} reused (holds), ${stat.backs} back images; ${(stat.frameMs / Math.max(1, stat.rendered)).toFixed(0)} ms per rendered frame per worker (build ${(stat.buildMs / Math.max(1, stat.rendered)).toFixed(0)} ms)`);
  console.log(`audio    ${nA} beat voices of ${cues.length} beats`);
  console.log(`encode   ${tries.join(', ')}  (${encS.toFixed(1)} s)`);
  console.log(`wrote    ${rel(mp4f)}  ${(size / 1e6).toFixed(2)} MB  ${(+probe.format.duration).toFixed(2)} s  ${v.width}x${v.height} ${v.r_frame_rate} ${v.codec_name} ${v.pix_fmt}  audio ${a ? a.codec_name : 'NONE'}`);
  console.log(`wrote    ${rel(srtf)}${clip ? '' : ', ' + rel(join(outDir, 'script.md'))}`);
  console.log(`wall     ${((Date.now() - T0) / 1000).toFixed(1)} s (render ${renderS.toFixed(1)} s)`);
  if (size > MAX_BYTES) { console.log('ERROR    file is over 19.8 MB even at crf ' + crf); bad++; }
  return bad;
}

function opt(argv, k) { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; }

async function main() {
  const argv = process.argv.slice(2);
  const target = argv.find((a, i) => !a.startsWith('--') && !['--shots', '--p', '--workers', '--crf'].includes(argv[i - 1]));
  if (!target || !(argv.includes('--stills') || argv.includes('--mp4'))) {
    console.error('usage: node tools/film.mjs <film>[:<theme>] --stills [--shots 3,miss] [--p 0.5]\n       node tools/film.mjs <film>[:<theme>] --mp4 [--shots a,b] [--workers 3] [--crf 20] [--keep]');
    process.exit(2);
  }
  const [f, want] = target.split(':');
  if (!/^[\w-]+$/.test(f) || !existsSync(join(ROOT, 'films', f + '.js'))) { console.error('no file films/' + f + '.js'); process.exit(2); }
  let bad = 0;
  if (argv.includes('--stills')) bad += await stills(f, want || null, argv);
  if (argv.includes('--mp4')) bad += await mp4(f, want || null, argv);
  killAll();
  process.exit(bad ? 1 : 0);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
